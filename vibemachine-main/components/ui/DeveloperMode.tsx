import React, { useCallback, useEffect, useState } from "react";
import {
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { RecordingScreen } from "./RecordingScreen";

export interface DeveloperModeProps {
  visible: boolean;
  onClose: () => void;
}

const DeveloperModeHeader: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  return (
    <View style={styles.header}>
      <Text style={styles.title}>Developer Mode</Text>
      <Pressable
        accessibilityLabel="Close developer tools"
        accessibilityRole="button"
        onPress={onClose}
        style={({ pressed }) => [styles.doneButton, pressed && styles.doneButtonPressed]}
      >
        <Text style={styles.doneButtonText}>Done</Text>
      </Pressable>
    </View>
  );
};

const ManagerRecordingSection: React.FC<{ onOpenManager: () => void }> = ({
  onOpenManager,
}) => {
  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>Manager Recording</Text>
      <Text style={styles.sectionSubtitle}>
        Review iOS voice session audio captured during testing. Files stay on this device.
      </Text>
      <Pressable
        accessibilityLabel="Open recording manager"
        accessibilityRole="button"
        onPress={onOpenManager}
        style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryButtonPressed]}
      >
        <Text style={styles.primaryButtonText}>Open Recording Manager</Text>
      </Pressable>
    </View>
  );
};

export const DeveloperMode: React.FC<DeveloperModeProps> = ({ visible, onClose }) => {
  const [recordingManagerVisible, setRecordingManagerVisible] = useState(false);

  useEffect(() => {
    if (!visible) {
      setRecordingManagerVisible(false);
    }
  }, [visible]);

  const handleOpenRecordingManager = useCallback(() => {
    setRecordingManagerVisible(true);
  }, []);

  return (
    <Modal
      animationType="slide"
      presentationStyle="pageSheet"
      supportedOrientations={["portrait"]}
      visible={visible}
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safeArea}>
        <DeveloperModeHeader onClose={onClose} />
        <ScrollView
          bounces
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
          style={styles.content}
        >
          <ManagerRecordingSection onOpenManager={handleOpenRecordingManager} />
        </ScrollView>
      </SafeAreaView>
      <RecordingScreen
        visible={recordingManagerVisible}
        onClose={() => setRecordingManagerVisible(false)}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F2F2F7",
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#C6C6C8",
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1C1C1E",
  },
  doneButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  doneButtonPressed: {
    backgroundColor: "rgba(0, 122, 255, 0.12)",
  },
  doneButtonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#007AFF",
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 32,
  },
  sectionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000000",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1C1C1E",
    marginBottom: 6,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: "#6E6E73",
    marginBottom: 16,
    lineHeight: 20,
  },
  primaryButton: {
    backgroundColor: "#0A84FF",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryButtonPressed: {
    backgroundColor: "#0060DF",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
});
