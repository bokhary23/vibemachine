import * as AuthSession from "expo-auth-session";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  deleteGDriveClientIdOverride,
  // new imports
  getGDriveClientId,
  getGDriveClientIdOverride,
  hasGDriveTokens,
  saveGDriveAccessToken,
  saveGDriveClientIdOverride,
  saveGDriveRefreshToken,
} from "../../lib/secure-storage";
import { revokeGDriveAccess } from "../../modules/vm-webrtc/src/ToolGDriveConnector";

type Props = {
  visible: boolean;
  onClose: () => void;
  onSave?: () => void;
};

const DEFAULT_CLIENT_ID_HINT =
  process.env.EXPO_PUBLIC_GOOGLE_API_CLIENT_ID || "xxxx-yyyy.apps.googleusercontent.com";

// Google OAuth config
const GOOGLE_DISCOVERY = {
  authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
  tokenEndpoint: "https://oauth2.googleapis.com/token",
  revocationEndpoint: "https://oauth2.googleapis.com/revoke",
} as const;

const CLIENT_ID_SUFFIX = ".apps.googleusercontent.com";
const SCOPES = [
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/drive.file",
];

// Build native redirect URI expected by Google for iOS clients: com.googleusercontent.apps.<client-id-core>:/oauthredirect
async function signInWithGoogleDrive() {
  const clientId = await getGDriveClientId();
  if (!clientId) {
    throw new Error("Missing Google Client ID. Set EXPO_PUBLIC_GOOGLE_API_CLIENT_ID or provide an override.");
  }

  const core = clientId.endsWith(CLIENT_ID_SUFFIX)
    ? clientId.slice(0, -CLIENT_ID_SUFFIX.length)
    : clientId;
  const nativeRedirect = core ? `com.googleusercontent.apps.${core}:/oauthredirect` : undefined;

  const redirectUri = AuthSession.makeRedirectUri({
    // iOS-only app per team decision; align with app.json scheme
    scheme: "vibemachine",
    path: "oauthredirect",
    native: nativeRedirect,
  });

  const request = new AuthSession.AuthRequest({
    clientId,
    responseType: AuthSession.ResponseType.Code,
    redirectUri,
    scopes: SCOPES,
    usePKCE: true,
    extraParams: {
      access_type: "offline",
      prompt: "consent",
    },
  });

  await request.makeAuthUrlAsync(GOOGLE_DISCOVERY);
  const result = await request.promptAsync(GOOGLE_DISCOVERY);

  if (result.type !== "success" || !result.params.code) {
    throw new Error("Google sign-in was cancelled or failed.");
  }

  const tokenResponse = await AuthSession.exchangeCodeAsync(
    {
      code: result.params.code,
      clientId,
      redirectUri,
      extraParams: { code_verifier: request.codeVerifier || "" },
    },
    { tokenEndpoint: GOOGLE_DISCOVERY.tokenEndpoint }
  );

  // Persist tokens using secure-storage helpers
  if (tokenResponse.accessToken) {
    await saveGDriveAccessToken(tokenResponse.accessToken);
  }
  if (tokenResponse.refreshToken) {
    await saveGDriveRefreshToken(tokenResponse.refreshToken);
  }

  return {
    accessToken: tokenResponse.accessToken,
    refreshToken: tokenResponse.refreshToken,
  };
}

// Small header action button
const HeaderAction = ({
  title,
  disabled,
  emphasis = false,
  onPress,
}: {
  title: string;
  disabled?: boolean;
  emphasis?: boolean;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    disabled={disabled}
    style={({ pressed }) => [
      styles.headerAction,
      pressed && !disabled ? styles.headerActionPressed : null,
    ]}
  >
    <Text
      style={[
        styles.headerActionText,
        emphasis ? styles.saveText : null,
        disabled ? styles.disabledText : null,
      ]}
    >
      {title}
    </Text>
  </Pressable>
);

// Small card-like action button
const ButtonCard = ({
  title,
  subtitle,
  variant = "primary",
  disabled,
  onPress,
  icon,
  onLongPress,
  suppressOnPressAfterLongPress = false,
}: {
  title: string;
  subtitle: string;
  variant?: "primary" | "destructive" | "secondary";
  disabled?: boolean;
  icon?: string;
  onPress: () => void;
  onLongPress?: () => void;
  suppressOnPressAfterLongPress?: boolean;
}) => {
  const baseStyle =
    variant === "destructive"
      ? styles.cardDestructive
      : variant === "secondary"
      ? styles.cardSecondary
      : styles.cardPrimary;

  const longPressFiredRef = useRef(false);

  const handlePress = () => {
    if (suppressOnPressAfterLongPress && longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }
    onPress();
  };

  const handleLongPress = () => {
    longPressFiredRef.current = true;
    onLongPress?.();
  };

  return (
    <Pressable
      accessibilityRole="button"
      onPress={handlePress}
      onLongPress={onLongPress ? handleLongPress : undefined}
      disabled={disabled}
      style={({ pressed }) => [
        styles.actionCard,
        baseStyle,
        pressed && !disabled ? styles.actionCardPressed : null,
        disabled ? styles.actionCardDisabled : null,
      ]}
    >
      <View style={styles.actionCardRow}>
        {icon ? <Text style={styles.actionIcon}>{icon}</Text> : null}
        <View style={styles.actionTexts}>
          <Text style={styles.actionTitle}>{title}</Text>
          <Text style={styles.actionSubtitle}>{subtitle}</Text>
        </View>
      </View>
    </Pressable>
  );
};

export const GDriveConnectorConfig: React.FC<Props> = ({
  visible,
  onClose,
  onSave,
}) => {
  const insets = useSafeAreaInsets();
  const [clientIdOverride, setClientIdOverride] = useState("");
  const [hasAuthTokens, setHasAuthTokens] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Load persisted override and token status on open
  useEffect(() => {
    if (!visible) return;
    const load = async () => {
      try {
        const [override, hasTokens] = await Promise.all([
          getGDriveClientIdOverride(),
          hasGDriveTokens(),
        ]);
        setClientIdOverride(override ?? "");
        setHasAuthTokens(Boolean(hasTokens));
      } catch {
        // no-op
      }
    };
    load();
  }, [visible]);

  const handleCancel = useCallback(() => {
    Keyboard.dismiss();
    onClose();
  }, [onClose]);

  const handleSave = useCallback(async () => {
    setIsLoading(true);
    try {
      const value = clientIdOverride.trim();
      if (value.length === 0) {
        await deleteGDriveClientIdOverride();
      } else {
        await saveGDriveClientIdOverride(value);
      }
      Alert.alert("Saved", "Google Client ID override has been updated.", [
        {
          text: "OK",
          onPress: () => {
            onSave?.();
            onClose();
          },
        },
      ]);
    } catch (e) {
      Alert.alert("Error", "Failed to save the Client ID override. Try again.");
    } finally {
      setIsLoading(false);
    }
  }, [clientIdOverride, onClose, onSave]);

  const handleConnect = useCallback(async () => {
    setIsLoading(true);
    try {
      await signInWithGoogleDrive();
      setHasAuthTokens(true);
      Alert.alert("Connected", "Google Drive is now connected.");
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Failed to sign in to Google Drive.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleDisconnect = useCallback(() => {
    Alert.alert(
      "Disconnect Google Drive",
      "This will sign you out and clear stored tokens.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Disconnect",
          style: "destructive",
          onPress: async () => {
            setIsLoading(true);
            try {
              await revokeGDriveAccess();
              setHasAuthTokens(false);
              Alert.alert("Disconnected", "Google Drive access has been revoked.");
            } catch {
              Alert.alert("Error", "Failed to clear tokens. Try again.");
            } finally {
              setIsLoading(false);
            }
          },
        },
      ]
    );
  }, []);

  const handleDisconnectLongPress = useCallback(async () => {
    try {
      const randomToken =
        "ya29." +
        Math.random().toString(36).slice(2) +
        Math.random().toString(36).slice(2);
      await saveGDriveAccessToken(randomToken);
      Alert.alert("access token randomized");
    } catch {
      Alert.alert("Error", "Failed to randomize access token.");
    }
  }, []);

  return (
    <Modal
      animationType="slide"
      presentationStyle="pageSheet"
      visible={visible}
      onRequestClose={handleCancel}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.keyboardAvoider}
        keyboardVerticalOffset={insets.top}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <SafeAreaView style={styles.safeArea}>
            {/* Header */}
            <View style={styles.header}>
              <HeaderAction title="Cancel" onPress={handleCancel} disabled={isLoading} />
              <Text style={styles.headerTitle}>Google Drive</Text>
              <HeaderAction
                title={isLoading ? "Saving..." : "Save"}
                onPress={handleSave}
                disabled={isLoading}
                emphasis
              />
            </View>

            {/* Content */}
            <View style={styles.content}>
              <View style={styles.iconContainer}>
                <Text style={styles.icon}>📂</Text>
              </View>

              <Text style={styles.title}>Google Drive Connector</Text>
              <Text style={styles.description}>
                Configure your Google Drive connection and Client ID override.
              </Text>

              <View style={styles.inputSection}>
                <Text style={styles.label}>Client ID Override</Text>
                <TextInput
                  style={styles.input}
                  value={clientIdOverride}
                  onChangeText={setClientIdOverride}
                  placeholder={DEFAULT_CLIENT_ID_HINT}
                  placeholderTextColor="#C7C7CC"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="off"
                  keyboardType="default"
                  editable={!isLoading}
                  returnKeyType="done"
                  onSubmitEditing={handleSave}
                />
                <Text style={styles.hint}>
                  Leave blank to use the default bundled Client ID. Override if you have your own Google OAuth 2.0 client ID you would like to use.
                </Text>
              </View>

              {/* Status banner moved above buttons */}
              {hasAuthTokens ? (
                <View style={styles.statusBannerConnected}>
                  <Text style={styles.statusIcon}>✓</Text>
                  <Text style={styles.statusTextConnected}>Connected to Google Drive</Text>
                </View>
              ) : (
                <View style={styles.statusBannerDisconnected}>
                  <Text style={styles.statusIcon}>•</Text>
                  <Text style={styles.statusTextDisconnected}>Not connected</Text>
                </View>
              )}

              <View style={styles.actionsGroup}>
                <ButtonCard
                  icon="🔗"
                  title="Connect"
                  subtitle="Connect with Google Drive"
                  variant="primary"
                  disabled={isLoading || hasAuthTokens}
                  onPress={handleConnect}
                />
                <ButtonCard
                  icon="🧹"
                  title="Disconnect"
                  subtitle="Disconnect and clear auth tokens"
                  variant="destructive"
                  disabled={!hasAuthTokens || isLoading}
                  onPress={handleDisconnect}
                  onLongPress={handleDisconnectLongPress}
                  suppressOnPressAfterLongPress
                />
              </View>

              <View style={styles.infoBox}>
                <Text style={styles.infoTitle}>Security</Text>
                <Text style={styles.infoText}>
                  🔒 Your auth tokens will not leave the device, and are stored in Expo Secure Store. On iOS it uses the OS Keychain.
                </Text>
              </View>
            </View>
          </SafeAreaView>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  keyboardAvoider: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: "#F5F5F7" },
  header: {
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E5EA",
    backgroundColor: "#FFFFFF",
  },
  headerAction: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 8,
    minWidth: 60,
  },
  headerActionPressed: { backgroundColor: "rgba(10, 132, 255, 0.08)" },
  headerActionText: { color: "#0A84FF", fontSize: 16, fontWeight: "600" },
  saveText: { fontWeight: "700" },
  disabledText: { color: "#C7C7CC" },
  headerTitle: { fontSize: 16, fontWeight: "600", color: "#1C1C1E" },

  content: { flex: 1, paddingHorizontal: 24, paddingTop: 32 },
  iconContainer: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: "#FFF3E6",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 24,
  },
  icon: { fontSize: 40 },
  title: { fontSize: 24, fontWeight: "700", color: "#1C1C1E", textAlign: "center", marginBottom: 12 },
  description: { fontSize: 15, color: "#636366", textAlign: "center", lineHeight: 22, marginBottom: 32 },

  inputSection: { marginBottom: 24 },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1C1C1E",
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#C7C7CC",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontSize: 16,
    color: "#1C1C1E",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  hint: { fontSize: 13, color: "#8E8E93", marginTop: 8 },

  actionsGroup: { gap: 12, marginTop: 8, marginBottom: 16 },
  actionCard: {
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
  },
  actionCardPressed: { opacity: 0.9 },
  actionCardDisabled: { opacity: 0.5 },
  cardPrimary: { backgroundColor: "#EAFBF1", borderColor: "#C7F0DA" },
  cardSecondary: { backgroundColor: "#F6F8FF", borderColor: "#E2E6FF" },
  cardDestructive: { backgroundColor: "#FFF5F5", borderColor: "#FFE0E0" },
  actionCardRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  actionIcon: { fontSize: 18 },
  actionTexts: { flex: 1 },
  actionTitle: { fontSize: 16, fontWeight: "600", color: "#1C1C1E" },
  actionSubtitle: { fontSize: 13, color: "#6E6E73", marginTop: 2 },

  statusBannerConnected: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E8F5E9",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  statusBannerDisconnected: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F2F2F7",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  statusIcon: { fontSize: 16, marginRight: 8 },
  statusTextConnected: { fontSize: 15, fontWeight: "600", color: "#2E7D32" },
  statusTextDisconnected: { fontSize: 15, fontWeight: "600", color: "#6E6E73" },

  infoBox: { backgroundColor: "#FFFFFF", borderRadius: 12, padding: 16, marginTop: 4 },
  infoTitle: { fontSize: 15, fontWeight: "600", color: "#1C1C1E", marginBottom: 8 },
  infoText: { fontSize: 14, color: "#636366", lineHeight: 20 },
});

export default GDriveConnectorConfig;
