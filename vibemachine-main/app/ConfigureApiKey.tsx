import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Modal,
  SafeAreaView,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { getApiKey, saveApiKey, deleteApiKey, isValidApiKey } from '../lib/secure-storage';
import { log } from '../lib/logger';
import * as Clipboard from 'expo-clipboard';

interface ConfigureApiKeyScreenProps {
  visible: boolean;
  onClose: () => void;
}

export const ConfigureApiKeyScreen: React.FC<ConfigureApiKeyScreenProps> = ({
  visible,
  onClose,
}) => {
  const [apiKey, setApiKey] = useState('');
  const [currentApiKey, setCurrentApiKey] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [scannerVisible, setScannerVisible] = useState(false);
  const [scanning, setScanning] = useState(false);
  const scanningRef = useRef(false);
  const [isShowingAlert, setIsShowingAlert] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [showNewKey, setShowNewKey] = useState(false);

  useEffect(() => {
    if (visible) {
      setApiKey('');
      setShowNewKey(false);
      loadCurrentApiKey();
    }
  }, [visible]);

  useEffect(() => {
    if (!scannerVisible) {
      scanningRef.current = false;
      const t = setTimeout(() => setScanning(false), 150);
      return () => clearTimeout(t);
    }
  }, [scannerVisible]);

  const showAlert = (title: string, message: string) => {
    if (isShowingAlert) return;
    setIsShowingAlert(true);
    requestAnimationFrame(() => {
      setTimeout(() => {
        Alert.alert(title, message, [
          {
            text: 'OK',
            onPress: () => {
              setIsShowingAlert(false);
            },
          },
        ]);
      }, 80);
    });
  };

  const loadCurrentApiKey = async () => {
    try {
      setIsLoading(true);
      log.info('🔄 ConfigureApiKeyScreen: Loading current API key...');
      const savedKey = await getApiKey();
      setCurrentApiKey(savedKey);
      log.info(
        '🔄 ConfigureApiKeyScreen: API key loaded result:',
        savedKey ? `exists (length: ${savedKey.length})` : 'not found'
      );
    } catch (error) {
      log.error('❌ ConfigureApiKeyScreen: Failed to load current API key:', error);
      Alert.alert('Error', 'Failed to load current API key');
    } finally {
      setIsLoading(false);
    }
  };

  const openScanner = async () => {
    try {
      if (!permission || !permission.granted) {
        const res = await requestPermission();
        if (!res.granted) {
          Alert.alert('Permission Required', 'Camera permission is needed to scan a QR code.');
          return;
        }
      }
      scanningRef.current = false;
      setScanning(false);
      setScannerVisible(true);
    } catch {
      Alert.alert('Error', 'Failed to access camera.');
    }
  };

  const getKeySnippet = (k: string) => {
    if (!k) return '';
    if (k.length <= 10) return k;
    return `${k.slice(0, 4)}...${k.slice(-6)}`;
  };

  const handleBarcodeScanned = ({ data }: { type: string; data: string }) => {
    if (scanningRef.current) return;
    scanningRef.current = true;
    setScanning(true);
    setScannerVisible(false);

    const candidate = (data || '').trim();
    if (!candidate) {
      showAlert('Scan Failed', 'QR code did not contain text.');
      return;
    }
    const snippet = getKeySnippet(candidate);

    if (!isValidApiKey(candidate)) {
      setApiKey(candidate);
      showAlert(
        'Invalid Key Format',
        `Scanned: ${snippet}\nDoes not look like a valid OpenAI API key. You can edit it manually.`
      );
      return;
    }
    setApiKey(candidate);
    showAlert('Scanned', `Scanned: ${snippet}\nAPI key captured. Review and tap Save.`);
  };

  const handleSave = async () => {
    const trimmedKey = apiKey.trim();

    if (!trimmedKey) {
      Alert.alert('Invalid Input', 'Please enter an API key');
      return;
    }

    if (!isValidApiKey(trimmedKey)) {
      Alert.alert(
        'Invalid API Key',
        'Please enter a valid OpenAI API key. It should start with "sk-" and be at least 20 characters long.'
      );
      return;
    }

    try {
      setIsSaving(true);
      await saveApiKey(trimmedKey);

      const verificationKey = await getApiKey();
      if (verificationKey) {
        setCurrentApiKey(verificationKey);
        log.info('✅ API key verified after save:', verificationKey ? 'exists' : 'missing');
      } else {
        log.error('❌ API key verification failed after save');
      }

      setApiKey('');

      Alert.alert('Success', 'API key has been saved securely', [
        {
          text: 'OK',
          onPress: onClose,
        },
      ]);
    } catch (error) {
      log.error('Failed to save API key:', error);
      Alert.alert('Error', 'Failed to save API key. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete API Key',
      'Are you sure you want to delete your saved API key? This action cannot be undone.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteApiKey();
              setCurrentApiKey(null);
              Alert.alert('Success', 'API key has been deleted');
            } catch (error) {
              log.error('Failed to delete API key:', error);
              Alert.alert('Error', 'Failed to delete API key. Please try again.');
            }
          },
        },
      ]
    );
  };

  const formatApiKeyForDisplay = (key: string): string => {
    if (key.length < 10) return key;
    return `${key.substring(0, 7)}...${key.substring(key.length - 4)}`;
  };

  const handlePasteNewKey = async () => {
    try {
      const text = (await Clipboard.getStringAsync()).trim();
      if (!text) {
        Alert.alert('Clipboard Empty', 'No text found to paste.');
        return;
      }
      setApiKey(text);
      if (!isValidApiKey(text)) {
        Alert.alert('Pasted Key Notice', 'Pasted text does not look like a valid OpenAI API key. You can edit it.');
      }
    } catch {
      Alert.alert('Error', 'Failed to read clipboard.');
    }
  };

  const handleCopyNewKey = async () => {
    try {
      await Clipboard.setStringAsync(apiKey);
      Alert.alert('Copied', 'New API key text copied to clipboard.');
    } catch {
      Alert.alert('Error', 'Failed to copy key.');
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      supportedOrientations={['portrait']}
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        {scannerVisible && (
          <View style={styles.scannerOverlay}>
            <CameraView
              style={StyleSheet.absoluteFillObject}
              onBarcodeScanned={scanningRef.current ? undefined : handleBarcodeScanned}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              facing="back"
            />
            <View style={styles.scannerMask}>
              <View style={styles.scanFrame} />
              <Text style={styles.scanInstruction}>
                Align QR code within frame (Simulator camera unavailable)
              </Text>
              <TouchableOpacity
                style={styles.closeScannerButton}
                onPress={() => {
                  setScannerVisible(false);
                  scanningRef.current = false;
                  setScanning(false);
                }}
              >
                <Text style={styles.closeScannerText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.headerButton}>
            <Text style={styles.cancelButton}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Configure API Key</Text>
          <TouchableOpacity
            onPress={handleSave}
            style={[styles.headerButton, (!apiKey.trim() || isSaving) && styles.disabledButton]}
            disabled={!apiKey.trim() || isSaving}
          >
            <Text
              style={[
                styles.saveButton,
                (!apiKey.trim() || isSaving) && styles.disabledButtonText,
              ]}
            >
              {isSaving ? 'Saving...' : 'Save'}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>🔑 OpenAI API Key</Text>
            <Text style={styles.sectionSubtitle}>
              Enter your OpenAI API key to enable voice conversations and audio transcription features.
            </Text>
          </View>

          <View style={styles.statusSection}>
            <View style={styles.statusHeader}>
              <Text style={styles.statusTitle}>Current Status</Text>
              {isLoading && <ActivityIndicator size="small" color="#007AFF" />}
            </View>

            {!isLoading && (
              <View
                style={[
                  styles.statusCard,
                  currentApiKey ? styles.statusCardActive : styles.statusCardInactive,
                ]}
              >
                <Text style={styles.statusLabel}>
                  {currentApiKey ? '✅ API Key Configured' : '❌ No API Key'}
                </Text>
                {currentApiKey && (
                  <>
                    <Text style={styles.statusValue}>{formatApiKeyForDisplay(currentApiKey)}</Text>
                    <TouchableOpacity style={styles.deleteButton} onPress={handleDelete}>
                      <Text style={styles.deleteButtonText}>Delete Key</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            )}
          </View>

          <View style={styles.inputSection}>
            <Text style={styles.inputLabel}>New API Key</Text>
            <TextInput
              style={styles.input}
              value={apiKey}
              onChangeText={setApiKey}
              placeholder="sk-..."
              placeholderTextColor="#8E8E93"
              secureTextEntry={!showNewKey}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="default"
              returnKeyType="done"
              onSubmitEditing={handleSave}
              editable={!isSaving}
            />
            <View style={styles.inputActionsRow}>
              <TouchableOpacity
                style={styles.inputActionButton}
                onPress={() => setShowNewKey((v) => !v)}
              >
                <Text style={styles.inputActionButtonText}>{showNewKey ? 'Hide' : 'Show'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.inputActionButton, !apiKey && styles.inputActionButtonDisabled]}
                disabled={!apiKey}
                onPress={handleCopyNewKey}
              >
                <Text
                  style={[
                    styles.inputActionButtonText,
                    !apiKey && styles.inputActionButtonTextDisabled,
                  ]}
                >
                  Copy
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.inputActionButton} onPress={handlePasteNewKey}>
                <Text style={styles.inputActionButtonText}>Paste</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.scanButton} onPress={openScanner} disabled={isSaving}>
              <Text style={styles.scanButtonText}>Scan QR Code</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.infoSection}>
            <Text style={styles.infoTitle}>💡 Information</Text>
            <Text style={styles.infoText}>• Your API key is stored securely using iOS Keychain Services</Text>
            <Text style={styles.infoText}>• This key is used for OpenAI's GPT and Whisper APIs</Text>
            <Text style={styles.infoText}>• Get your API key from platform.openai.com</Text>
            <Text style={styles.infoText}>• API usage will be billed to your OpenAI account</Text>
          </View>

          <View style={styles.securitySection}>
            <Text style={styles.securityTitle}>🔒 Security</Text>
            <Text style={styles.securityText}>
              Your API key is encrypted and stored locally on your device. It's never transmitted to any third-party
              servers except OpenAI's official APIs.
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 17,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#C6C6C8',
  },
  headerButton: {
    minWidth: 60,
    minHeight: 44,
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    color: '#000000',
    textAlign: 'center',
    flex: 1,
  },
  cancelButton: {
    fontSize: 17,
    color: '#007AFF',
    fontWeight: '400',
  },
  saveButton: {
    fontSize: 17,
    color: '#007AFF',
    fontWeight: '600',
    textAlign: 'right',
  },
  disabledButton: {
    opacity: 0.5,
  },
  disabledButtonText: {
    color: '#8E8E93',
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
  },
  section: {
    marginBottom: 30,
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#000000',
    marginBottom: 8,
  },
  sectionSubtitle: {
    fontSize: 16,
    color: '#8E8E93',
    lineHeight: 22,
  },
  statusSection: {
    marginBottom: 30,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  statusTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000000',
  },
  statusCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
  },
  statusCardActive: {
    borderLeftColor: '#34C759',
  },
  statusCardInactive: {
    borderLeftColor: '#FF3B30',
  },
  statusLabel: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  statusValue: {
    fontSize: 14,
    color: '#8E8E93',
    fontFamily: 'Menlo',
    marginBottom: 12,
  },
  deleteButton: {
    backgroundColor: '#FF3B30',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    alignSelf: 'flex-start',
  },
  deleteButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  inputSection: {
    marginBottom: 30,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000000',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#000000',
    fontFamily: 'Menlo',
    borderWidth: 1,
    borderColor: '#E5E5EA',
  },
  inputActionsRow: {
    flexDirection: 'row',
    marginTop: 8,
    gap: 8,
  },
  inputActionButton: {
    backgroundColor: '#EFEFF4',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  inputActionButtonDisabled: {
    opacity: 0.5,
  },
  inputActionButtonText: {
    color: '#007AFF',
    fontSize: 14,
    fontWeight: '600',
  },
  inputActionButtonTextDisabled: {
    color: '#8E8E93',
  },
  scanButton: {
    marginTop: 12,
    backgroundColor: '#007AFF',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  scanButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  scannerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#000',
    zIndex: 100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scannerMask: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  scanFrame: {
    width: 260,
    height: 260,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    borderRadius: 16,
    backgroundColor: 'transparent',
  },
  scanInstruction: {
    marginTop: 24,
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '500',
  },
  closeScannerButton: {
    position: 'absolute',
    top: 50,
    right: 24,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  closeScannerText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  infoSection: {
    backgroundColor: '#E3F2FD',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderLeftWidth: 4,
    borderLeftColor: '#2196F3',
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1976D2',
    marginBottom: 12,
  },
  infoText: {
    fontSize: 14,
    color: '#1976D2',
    lineHeight: 20,
    marginBottom: 6,
  },
  securitySection: {
    backgroundColor: '#E8F5E8',
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#34C759',
  },
  securityTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2E7D32',
    marginBottom: 8,
  },
  securityText: {
    fontSize: 14,
    color: '#2E7D32',
    lineHeight: 20,
  },
});
