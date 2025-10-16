import Foundation

final class WebRTCEventHandler {
  typealias Logger = (_ level: OpenAIWebRTCClient.NativeLogLevel, _ message: String, _ metadata: [String: Any]?) -> Void

  // Default inactivity threshold (seconds) before auto-disconnect
  static let defaultIdleTimeout: TimeInterval = 60

  struct ToolContext {
    let githubConnectorDelegate: BaseTool?
    let gdriveConnectorDelegate: BaseTool?
    let gpt5GDriveFixerDelegate: BaseTool?
    let gpt5WebSearchDelegate: BaseTool?
    let sendToolCallError: (_ callId: String, _ error: String) -> Void
  }

  private let logger: Logger
  private let idleQueue = DispatchQueue(label: "com.vibemachine.webrtc.idle-monitor")
  private var idleTimer: DispatchSourceTimer?
  private var idleDebugTimer: DispatchSourceTimer?
  private var idleTimeoutHandler: (() -> Void)?
  private var lastActivityAt: Date?
  private var idleTimeoutSeconds: TimeInterval = WebRTCEventHandler.defaultIdleTimeout
  private var isIdleMonitoringActive = false
  private let idleDebugInterval: TimeInterval = 2

  init(logger: @escaping Logger) {
    self.logger = logger
  }

  func handle(event: [String: Any], context: ToolContext) {
    guard let eventType = event["type"] as? String else {
      logger(.warn, "Received event without type", ["event": String(describing: event)])
      return
    }

    if shouldResetIdleTimer(for: eventType) {
      logger(.debug, "[IdleTimer] Event activity detected", ["eventType": eventType])
      recordIdleActivity(source: "event:\(eventType)")
    }

    logger(.debug, "WebRTC event received", [
      "type": eventType,
      "payloadDescription": String(describing: event)
    ])

    switch eventType {
    case "response.function_call_arguments.done":
      handleToolCallEvent(event, context: context)
    default:
      logger(.debug, "Unhandled WebRTC event", ["type": eventType])
    }
  }

  func startIdleMonitoring(timeout: TimeInterval = WebRTCEventHandler.defaultIdleTimeout, onTimeout: @escaping () -> Void) {
    idleQueue.async {
      self.idleTimeoutSeconds = max(timeout, 1)
      self.idleTimeoutHandler = onTimeout
      self.isIdleMonitoringActive = true
      self.lastActivityAt = Date()
      self.logger(
        .info,
        "[IdleTimer] Monitoring started",
        ["timeoutSeconds": self.idleTimeoutSeconds]
      )
      self.scheduleIdleTimerLocked(reason: "monitoring_started")
      self.scheduleIdleDebugTimerLocked()
    }
  }

  func stopIdleMonitoring(reason: String = "monitoring_stopped") {
    idleQueue.async {
      guard self.isIdleMonitoringActive else { return }
      self.isIdleMonitoringActive = false
      self.cancelIdleTimerLocked()
      self.cancelIdleDebugTimerLocked()
      self.idleTimeoutHandler = nil
      self.lastActivityAt = nil
      self.logger(.debug, "[IdleTimer] Monitoring stopped", ["reason": reason])
    }
  }

  func recordExternalActivity(reason: String) {
    logger(.debug, "[IdleTimer] External activity detected", ["reason": reason])
    recordIdleActivity(source: "external:\(reason)")
  }

  // MARK: - Idle Detection Helpers

  private func shouldResetIdleTimer(for eventType: String) -> Bool {
    let passiveEvents: Set<String> = [
      "response.create",
      "session.update",
      "session.config",
      "session.configuration",
      "session.keepalive",
      "session.keep_alive",
      "session.ping"
    ]

    if passiveEvents.contains(eventType) {
      return false
    }

    let activityPrefixes = [
      "response.",
      "conversation.",
      "input_audio_buffer.",
      "input_audio.",
      "output_audio.",
      "tool.",
      "transcript.",
      "turn.",
      "speech."
    ]

    if activityPrefixes.contains(where: { eventType.hasPrefix($0) }) {
      return true
    }

    // Fallback: treat deltas or completion markers as activity
    if eventType.contains("delta") || eventType.contains("done") || eventType.contains("error") {
      return true
    }

    return false
  }

  private func recordIdleActivity(source: String) {
    idleQueue.async {
      guard self.isIdleMonitoringActive else { return }
      self.lastActivityAt = Date()
      self.logger(.debug, "[IdleTimer] Timer reset", [
        "source": source,
        "timeoutSeconds": self.idleTimeoutSeconds
      ])
      self.scheduleIdleTimerLocked(reason: source)
      self.scheduleIdleDebugTimerLocked()
    }
  }

  private func scheduleIdleTimerLocked(reason: String) {
    cancelIdleTimerLocked()

    guard isIdleMonitoringActive else { return }

    let timer = DispatchSource.makeTimerSource(flags: [], queue: idleQueue)
    timer.schedule(deadline: .now() + idleTimeoutSeconds)
    timer.setEventHandler { [weak self] in
      self?.handleIdleTimeoutLocked()
    }
    timer.resume()
    idleTimer = timer

    logger(.debug, "[IdleTimer] Timer scheduled", [
      "reason": reason,
      "timeoutSeconds": idleTimeoutSeconds
    ])
  }

  private func cancelIdleTimerLocked() {
    idleTimer?.setEventHandler {}
    idleTimer?.cancel()
    idleTimer = nil
  }

  private func scheduleIdleDebugTimerLocked() {
    cancelIdleDebugTimerLocked()

    guard isIdleMonitoringActive else { return }

    let timer = DispatchSource.makeTimerSource(flags: [], queue: idleQueue)
    timer.schedule(deadline: .now() + idleDebugInterval, repeating: idleDebugInterval)
    timer.setEventHandler { [weak self] in
      self?.logIdleCountdownLocked()
    }
    timer.resume()
    idleDebugTimer = timer
  }

  private func cancelIdleDebugTimerLocked() {
    idleDebugTimer?.setEventHandler {}
    idleDebugTimer?.cancel()
    idleDebugTimer = nil
  }

  private func logIdleCountdownLocked() {
    guard isIdleMonitoringActive else { return }

    let remaining: TimeInterval
    if let lastActivityAt {
      let elapsed = Date().timeIntervalSince(lastActivityAt)
      remaining = max(idleTimeoutSeconds - elapsed, 0)
    } else {
      remaining = idleTimeoutSeconds
    }

    logger(.debug, "[IdleTimer] Countdown update", [
      "isMonitoring": isIdleMonitoringActive,
      "lastActivityAt": lastActivityAt as Any,
      "secondsRemaining": "\(Int(remaining))/\(Int(idleTimeoutSeconds))"
    ])
  }

  private func handleIdleTimeoutLocked() {
    guard isIdleMonitoringActive else { return }
    isIdleMonitoringActive = false

    let handler = idleTimeoutHandler
    idleTimeoutHandler = nil
    let lastActivity = lastActivityAt

    logger(.warn, "[IdleTimer] Timeout reached", [
      "timeoutSeconds": idleTimeoutSeconds,
      "lastActivityAt": lastActivity as Any
    ])

    DispatchQueue.main.async {
      handler?()
    }

    cancelIdleTimerLocked()
    cancelIdleDebugTimerLocked()
    lastActivityAt = nil
  }

  private func handleToolCallEvent(_ event: [String: Any], context: ToolContext) {
    guard let callId = event["call_id"] as? String,
          let toolName = event["name"] as? String,
          let argumentsJSON = event["arguments"] as? String else {
      logger(.warn, "Tool call event missing required fields", ["event": String(describing: event)])
      return
    }

    logger(.info, "Tool call received", [
      "callId": callId,
      "name": toolName
    ])

    respondToToolCall(callId: callId, toolName: toolName, argumentsJSON: argumentsJSON, context: context)
  }

  private func respondToToolCall(
    callId: String,
    toolName: String,
    argumentsJSON: String,
    context: ToolContext
  ) {
    logger(.info, "Dispatching tool call", [
      "callId": callId,
      "tool": toolName,
      "argsLen": argumentsJSON.count
    ])

    switch toolName {
    case "github_connector":
      guard let delegate = context.githubConnectorDelegate else {
        logger(.warn, "Github connector tool requested but no delegate configured", nil)
        context.sendToolCallError(callId, "Tool not configured: \(toolName)")
        return
      }
      delegate.handleToolCall(callId: callId, argumentsJSON: argumentsJSON)

    case "gdrive_connector":
      guard let delegate = context.gdriveConnectorDelegate else {
        logger(.warn, "GDrive connector tool requested but no delegate configured", nil)
        context.sendToolCallError(callId, "Tool not configured: \(toolName)")
        return
      }
      delegate.handleToolCall(callId: callId, argumentsJSON: argumentsJSON)

    case "GPT5-gdrive-fixer":
      guard let delegate = context.gpt5GDriveFixerDelegate else {
        logger(.warn, "GPT5 GDrive fixer tool requested but no delegate configured", nil)
        context.sendToolCallError(callId, "Tool not configured: \(toolName)")
        return
      }
      delegate.handleToolCall(callId: callId, argumentsJSON: argumentsJSON)

    case "GPT5-web-search":
      guard let delegate = context.gpt5WebSearchDelegate else {
        logger(.warn, "GPT5 web search tool requested but no delegate configured", nil)
        context.sendToolCallError(callId, "Tool not configured: \(toolName)")
        return
      }
      delegate.handleToolCall(callId: callId, argumentsJSON: argumentsJSON)

    default:
      logger(.warn, "Unknown tool requested", ["tool": toolName])
      context.sendToolCallError(callId, "Unknown tool: \(toolName)")
    }
  }
}
