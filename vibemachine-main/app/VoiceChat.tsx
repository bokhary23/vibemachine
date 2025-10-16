import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { log } from "../lib/logger";
import VmWebrtcModule, {
  closeOpenAIConnectionAsync,
  openOpenAIConnectionAsync,
  type BaseOpenAIConnectionOptions,
  type OpenAIConnectionOptions,
  type OpenAIConnectionState,
  type IdleTimeoutEventPayload,
} from "../modules/vm-webrtc";
import { composeMainPrompt } from "../lib/mainPrompt";
import type { VadMode } from "../lib/vadPreference";

export type AudioOutput = "handset" | "speakerphone";

type VoiceChatProps = {
  baseConnectionOptions: BaseOpenAIConnectionOptions | null;
  hasMicPermission: boolean;
  permissionError: string | null;
  selectedVoice: string;
  selectedVadMode: VadMode;
  mainPromptAddition: string;
};

export function VoiceChat({
  baseConnectionOptions,
  hasMicPermission,
  permissionError,
  selectedVoice,
  selectedVadMode,
  mainPromptAddition,
}: VoiceChatProps) {
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [audioOutput, setAudioOutput] = useState<AudioOutput>("handset");
  const [isAdvancedExpanded, setIsAdvancedExpanded] = useState(false);

  useEffect(() => {
    if (!VmWebrtcModule?.addListener) {
      return undefined;
    }

    const subscription = VmWebrtcModule.addListener(
      "onIdleTimeout",
      (payload: IdleTimeoutEventPayload) => {
        log.warn("Voice session ended due to inactivity", payload);
        Alert.alert("Session Ended", "Disconnected due to inactivity.");
        setIsSessionActive(false);
        setIsStopping(false);
        setIsConnecting(false);
      }
    );

    return () => {
      subscription.remove?.();
    };
  }, [setIsConnecting, setIsSessionActive, setIsStopping]);

  const handleStartVoiceSession = useCallback(async () => {
    if (isSessionActive || isConnecting) {
      log.debug("Start voice session pressed while busy", {
        isSessionActive,
        isConnecting,
      });
      return;
    }

    if (Platform.OS !== "ios") {
      log.warn("Attempted to start a voice session on an unsupported platform", { platform: Platform.OS });
      Alert.alert("VmWebrtc", "Voice sessions are currently limited to iOS.");
      return;
    }

    if (!hasMicPermission) {
      log.error("Microphone permission missing. Aborting voice session.");
      Alert.alert("VmWebrtc", "Please enable microphone access to start a voice session.");
      return;
    }

    if (!baseConnectionOptions) {
      log.error("Missing OpenAI connection options. API key must be configured before connecting.");
      Alert.alert("VmWebrtc", "Missing EXPO_PUBLIC_OPENAI_API_KEY environment variable.");
      return;
    }

    try {
      const resolvedPrompt = composeMainPrompt(mainPromptAddition);

      log.info("Starting OpenAI voice session", {
        hasApiKey: Boolean(baseConnectionOptions.apiKey),
        hasBaseUrl: Boolean(baseConnectionOptions.baseUrl),
        hasModel: Boolean(baseConnectionOptions.model),
        audioOutput,
        voice: selectedVoice,
        hasInstructions: resolvedPrompt.trim().length > 0,
        hasCustomAddition: mainPromptAddition.trim().length > 0,
      });
      setIsConnecting(true);
      setIsSessionActive(false);
      const customConnectionOptions: OpenAIConnectionOptions = {
        ...baseConnectionOptions,
        voice: selectedVoice,
        audioOutput,
        instructions: resolvedPrompt,
        vadMode: selectedVadMode,
      };
      const state: OpenAIConnectionState = await openOpenAIConnectionAsync(customConnectionOptions);
      log.info("OpenAI voice session resolved", { state });
      const connected = state === "connected" || state === "completed";
      setIsSessionActive(connected);
      if (!connected) {
        log.warn("Voice session resolved without reaching a connected state", { state });
      }
    } catch (error) {
      log.error("Failed to start OpenAI voice session", error);
      const message = error instanceof Error ? error.message : "Unexpected error";
      Alert.alert("VmWebrtc", message);
      setIsSessionActive(false);
    } finally {
      log.debug("OpenAI voice session connect flow finished");
      setIsConnecting(false);
    }
  }, [
    audioOutput,
    baseConnectionOptions,
    hasMicPermission,
    isConnecting,
    isSessionActive,
    mainPromptAddition,
    selectedVoice,
    selectedVadMode,
  ]);

  const handleStopVoiceSession = useCallback(async () => {
    if (!isSessionActive || isStopping) {
      log.debug("Stop voice session pressed without an active session", {
        isSessionActive,
        isStopping,
      });
      return;
    }

    setIsStopping(true);

    try {
      const state: OpenAIConnectionState = await closeOpenAIConnectionAsync();
      log.info("OpenAI voice session closed", { state });
      if (state !== "closed") {
        log.warn("Voice session reported a non-closed state after stop", { state });
      }
    } catch (error) {
      log.error("Failed to stop OpenAI voice session", error);
      const message = error instanceof Error ? error.message : "Unexpected error";
      Alert.alert("VmWebrtc", message);
    } finally {
      setIsStopping(false);
      setIsSessionActive(false);
      setIsConnecting(false);
    }
  }, [isSessionActive, isStopping]);

  const handleToggleAdvanced = useCallback(() => {
    setIsAdvancedExpanded((prev) => {
      const next = !prev;
      log.debug("Advanced customization toggled", { isExpanded: next });
      return next;
    });
  }, []);

  const handleToggleSpeakerphone = useCallback((nextValue: boolean) => {
    const next: AudioOutput = nextValue ? "speakerphone" : "handset";
    setAudioOutput(next);
    log.info("Audio output preference updated", { value: next });
  }, []);

  const isSpeakerphone = audioOutput === "speakerphone";

  const isSessionButtonDisabled = useMemo(
    () => (isSessionActive ? isStopping : isConnecting || !hasMicPermission),
    [isConnecting, isSessionActive, isStopping, hasMicPermission],
  );

  const sessionButtonLabel = useMemo(() => {
    if (isStopping) {
      return "Stopping…";
    }
    if (isConnecting) {
      return "Connecting…";
    }
    return isSessionActive ? "⏹️ Stop Chatting" : "🎙️ Start Chatting";
  }, [isConnecting, isSessionActive, isStopping]);

  const sessionButtonAccessibilityLabel = useMemo(() => {
    if (isSessionActive) {
      return isStopping ? "Stopping chat" : "Stop chatting";
    }
    return isConnecting ? "Connecting chat" : "Start chatting";
  }, [isConnecting, isSessionActive, isStopping]);

  const sessionButtonTextStyles = useMemo(() => {
    const base = [styles.buttonText, isSessionActive ? styles.stopButtonText : styles.startButtonText];
    if (isSessionButtonDisabled) {
      base.push(styles.disabledButtonText);
    }
    return base;
  }, [isSessionActive, isSessionButtonDisabled]);

  return (
    <View style={styles.content}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={sessionButtonAccessibilityLabel}
        style={({ pressed }) => {
          const baseStyles = [styles.buttonBase];

          if (isSessionActive) {
            baseStyles.push(styles.stopButton);
          } else {
            baseStyles.push(styles.startButton);
          }

          if (isSessionButtonDisabled) {
            baseStyles.push(styles.disabledButton);
          } else {
            baseStyles.push(styles.buttonShadow);
            if (pressed) {
              baseStyles.push(isSessionActive ? styles.stopButtonPressed : styles.startButtonPressed);
            }
          }

          return baseStyles;
        }}
        onPress={isSessionActive ? handleStopVoiceSession : handleStartVoiceSession}
        disabled={isSessionButtonDisabled}
      >
        <Text style={sessionButtonTextStyles}>{sessionButtonLabel}</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Toggle advanced customization"
        onPress={handleToggleAdvanced}
        style={({ pressed }) => [styles.advancedToggle, pressed && styles.advancedTogglePressed]}
      >
        <Text style={styles.advancedToggleText}>Advanced</Text>
        <Text style={styles.advancedToggleChevron}>{isAdvancedExpanded ? "⌃" : "⌄"}</Text>
      </Pressable>

      {isAdvancedExpanded ? (
        <View style={styles.advancedPanel}>
          <View style={styles.advancedRow}>
            <View style={styles.advancedRowCopy}>
              <Text style={styles.advancedRowLabel}>Speaker Mode</Text>
            </View>
            <View style={styles.advancedRowControl}>
              <Text style={styles.advancedRowIcon}>{isSpeakerphone ? "🔊" : "🔈"}</Text>
              <Switch
                accessibilityLabel="Toggle speakerphone output"
                value={isSpeakerphone}
                onValueChange={handleToggleSpeakerphone}
                ios_backgroundColor="#D1D1D6"
                trackColor={{ false: "#D1D1D6", true: "#34C759" }}
              />
            </View>
          </View>
        </View>
      ) : null}

      {!hasMicPermission && permissionError ? (
        <Text style={styles.permissionWarning}>{permissionError}</Text>
      ) : null}
    </View>
  );
}

export default VoiceChat;

const styles = StyleSheet.create({
  content: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  buttonBase: {
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 24,
    minWidth: 220,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
  },
  buttonShadow: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 2,
  },
  startButton: {
    backgroundColor: "#E8F5E8",
    borderColor: "#4CAF50",
    // Increase tap target ~25% for Start state only
    paddingVertical: 18,
    paddingHorizontal: 30,
    minWidth: 275,
    minHeight: 55,
  },
  startButtonPressed: {
    backgroundColor: "#DDEFD9",
    borderColor: "#4CAF50",
  },
  stopButton: {
    backgroundColor: "#FFE8E8",
    borderColor: "#FF6B6B",
  },
  stopButtonPressed: {
    backgroundColor: "#F9DADA",
    borderColor: "#FF6B6B",
  },
  disabledButton: {
    backgroundColor: "#F5F5F5",
    borderColor: "#CCCCCC",
  },
  buttonText: {
    fontSize: 18,
    fontWeight: "600",
  },
  startButtonText: {
    color: "#2E7D32",
    // Make Start CTA a bit bolder
    fontWeight: "700",
  },
  stopButtonText: {
    color: "#D32F2F",
  },
  disabledButtonText: {
    color: "#8E8E93",
  },
  advancedToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E5EA",
    backgroundColor: "#F8F8F8",
    marginTop: 32,
  },
  advancedTogglePressed: {
    backgroundColor: "#EFEFF4",
  },
  advancedToggleText: {
    // De-emphasize secondary control per HIG
    fontSize: 15,
    fontWeight: "500",
    color: "#1C1C1E",
    opacity: 0.7,
  },
  advancedToggleChevron: {
    fontSize: 18,
    color: "#8E8E93",
  },
  advancedPanel: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#E5E5EA",
    borderRadius: 16,
    padding: 20,
    marginTop: 16,
    backgroundColor: "#FFFFFF",
    gap: 16,
    alignItems: "flex-start",
  },
  advancedRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
  },
  advancedRowCopy: {
    flex: 1,
  },
  advancedRowLabel: {
    fontSize: 16,
    fontWeight: "500",
    color: "#1C1C1E",
  },
  advancedRowDescription: {
    marginTop: 4,
    fontSize: 13,
    color: "#6E6E73",
  },
  advancedRowControl: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  advancedRowIcon: {
    fontSize: 20,
  },
  permissionWarning: {
    marginTop: 12,
    color: "#D0021B",
    fontSize: 14,
    textAlign: "center",
  },
});
