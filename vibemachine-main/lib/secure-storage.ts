import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { log } from './logger';

const OPENAI_API_KEY = 'VIBEFLUENT_OPENAI_API_KEY';
const GITHUB_TOKEN_KEY = 'VIBEMACHINE_GITHUB_TOKEN';

// Google Drive Keys
const GDRIVE_CLIENT_ID_OVERRIDE_KEY = 'VIBEMACHINE_GDRIVE_CLIENT_ID_OVERRIDE';
const GDRIVE_ACCESS_TOKEN_KEY = 'VIBEMACHINE_GDRIVE_ACCESS_TOKEN';
const GDRIVE_REFRESH_TOKEN_KEY = 'VIBEMACHINE_GDRIVE_REFRESH_TOKEN';

export async function saveApiKey(apiKey: string): Promise<void> {
  log.info('🔄 Attempting to save API key, length:', apiKey?.length);

  try {
    await SecureStore.setItemAsync(OPENAI_API_KEY, apiKey);
    log.info('✅ API key saved to SecureStore successfully');

    const verification = await SecureStore.getItemAsync(OPENAI_API_KEY);
    if (verification) {
      log.info('✅ SecureStore verification successful, length:', verification.length);
    } else {
      log.error('❌ SecureStore verification failed');
    }
  } catch (secureStoreError) {
    log.warn('⚠️ SecureStore failed, falling back to AsyncStorage:', secureStoreError);

    try {
      await AsyncStorage.setItem(OPENAI_API_KEY, apiKey);
      log.info('✅ API key saved to AsyncStorage (fallback) successfully');

      const verification = await AsyncStorage.getItem(OPENAI_API_KEY);
      if (verification) {
        log.info('✅ AsyncStorage verification successful, length:', verification.length);
      } else {
        log.error('❌ AsyncStorage verification failed');
      }
    } catch (asyncStorageError) {
      log.error('❌ Both SecureStore and AsyncStorage failed:', asyncStorageError);
      throw asyncStorageError;
    }
  }
}

export async function getApiKey(): Promise<string | null> {
  log.info('🔄 Attempting to retrieve OpenAI API key...');

  try {
    const apiKey = await SecureStore.getItemAsync(OPENAI_API_KEY);
    if (apiKey) {
      log.info('✅ OpenAI API key retrieved from SecureStore, length:', apiKey.length);
      return apiKey;
    }

    log.info('ℹ️ No OpenAI API key found in SecureStore, checking AsyncStorage...');
    const asyncStorageKey = await AsyncStorage.getItem(OPENAI_API_KEY);
    if (asyncStorageKey) {
      log.info('✅ OpenAI API key retrieved from AsyncStorage (fallback), length:', asyncStorageKey.length);
      return asyncStorageKey;
    }

    log.info('ℹ️ No OpenAI API key found in either SecureStore or AsyncStorage');
    return null;
  } catch (secureStoreError) {
    log.warn('⚠️ SecureStore failed, checking AsyncStorage:', secureStoreError);

    try {
      const apiKey = await AsyncStorage.getItem(OPENAI_API_KEY);
      if (apiKey) {
        log.info('✅ OpenAI API key retrieved from AsyncStorage (fallback), length:', apiKey.length);
        return apiKey;
      }

      log.info('ℹ️ No OpenAI API key found in AsyncStorage fallback');
      return null;
    } catch (asyncStorageError) {
      log.error('❌ Both SecureStore and AsyncStorage failed:', asyncStorageError);
      return null;
    }
  }
}

export async function deleteApiKey(): Promise<void> {
  log.info('🔄 Attempting to delete API key from all storage locations...');

  const errors: Error[] = [];

  try {
    await SecureStore.deleteItemAsync(OPENAI_API_KEY);
    log.info('✅ API key deleted from SecureStore');
  } catch (secureStoreError) {
    log.warn('⚠️ Failed to delete from SecureStore (may not exist):', secureStoreError);
    errors.push(secureStoreError as Error);
  }

  try {
    await AsyncStorage.removeItem(OPENAI_API_KEY);
    log.info('✅ API key deleted from AsyncStorage');
  } catch (asyncStorageError) {
    log.warn('⚠️ Failed to delete from AsyncStorage (may not exist):', asyncStorageError);
    errors.push(asyncStorageError as Error);
  }

  if (errors.length === 2) {
    log.error('❌ Failed to delete API key from both storage locations');
    throw errors[0];
  }

  log.info('✅ API key deletion completed');
}

export async function hasApiKey(): Promise<boolean> {
  try {
    const apiKey = await getApiKey();
    return apiKey !== null && apiKey.length > 0;
  } catch (error) {
    log.error('❌ Failed to check API key existence:', error);
    return false;
  }
}

export function isValidApiKey(apiKey: string): boolean {
  return !!apiKey && apiKey.startsWith('sk-') && apiKey.length > 20;
}

// GitHub Token Functions
export async function saveGithubToken(token: string): Promise<void> {
  log.info('🔄 Attempting to save GitHub token, length:', token?.length);

  try {
    await SecureStore.setItemAsync(GITHUB_TOKEN_KEY, token);
    log.info('✅ GitHub token saved to SecureStore successfully');

    const verification = await SecureStore.getItemAsync(GITHUB_TOKEN_KEY);
    if (verification) {
      log.info('✅ SecureStore verification successful, length:', verification.length);
    } else {
      log.error('❌ SecureStore verification failed');
    }
  } catch (secureStoreError) {
    log.warn('⚠️ SecureStore failed, falling back to AsyncStorage:', secureStoreError);

    try {
      await AsyncStorage.setItem(GITHUB_TOKEN_KEY, token);
      log.info('✅ GitHub token saved to AsyncStorage (fallback) successfully');

      const verification = await AsyncStorage.getItem(GITHUB_TOKEN_KEY);
      if (verification) {
        log.info('✅ AsyncStorage verification successful, length:', verification.length);
      } else {
        log.error('❌ AsyncStorage verification failed');
      }
    } catch (asyncStorageError) {
      log.error('❌ Both SecureStore and AsyncStorage failed:', asyncStorageError);
      throw asyncStorageError;
    }
  }
}

export async function getGithubToken(): Promise<string | null> {
  log.info('🔄 Attempting to retrieve GitHub token...');

  try {
    const token = await SecureStore.getItemAsync(GITHUB_TOKEN_KEY);
    if (token) {
      log.info('✅ GitHub token retrieved from SecureStore, length:', token.length);
      return token;
    }

    log.info('ℹ️ No GitHub token found in SecureStore, checking AsyncStorage...');
    const asyncStorageToken = await AsyncStorage.getItem(GITHUB_TOKEN_KEY);
    if (asyncStorageToken) {
      log.info('✅ GitHub token retrieved from AsyncStorage (fallback), length:', asyncStorageToken.length);
      return asyncStorageToken;
    }

    log.info('ℹ️ No GitHub token found in either SecureStore or AsyncStorage');
    return null;
  } catch (secureStoreError) {
    log.warn('⚠️ SecureStore failed, checking AsyncStorage:', secureStoreError);

    try {
      const token = await AsyncStorage.getItem(GITHUB_TOKEN_KEY);
      if (token) {
        log.info('✅ GitHub token retrieved from AsyncStorage (fallback), length:', token.length);
        return token;
      }

      log.info('ℹ️ No GitHub token found in AsyncStorage fallback');
      return null;
    } catch (asyncStorageError) {
      log.error('❌ Both SecureStore and AsyncStorage failed:', asyncStorageError);
      return null;
    }
  }
}

export async function deleteGithubToken(): Promise<void> {
  log.info('🔄 Attempting to delete GitHub token from all storage locations...');

  const errors: Error[] = [];

  try {
    await SecureStore.deleteItemAsync(GITHUB_TOKEN_KEY);
    log.info('✅ GitHub token deleted from SecureStore');
  } catch (secureStoreError) {
    log.warn('⚠️ Failed to delete from SecureStore (may not exist):', secureStoreError);
    errors.push(secureStoreError as Error);
  }

  try {
    await AsyncStorage.removeItem(GITHUB_TOKEN_KEY);
    log.info('✅ GitHub token deleted from AsyncStorage');
  } catch (asyncStorageError) {
    log.warn('⚠️ Failed to delete from AsyncStorage (may not exist):', asyncStorageError);
    errors.push(asyncStorageError as Error);
  }

  if (errors.length === 2) {
    log.error('❌ Failed to delete GitHub token from both storage locations');
    throw errors[0];
  }

  log.info('✅ GitHub token deletion completed');
}

export async function hasGithubToken(): Promise<boolean> {
  try {
    const token = await getGithubToken();
    return token !== null && token.length > 0;
  } catch (error) {
    log.error('❌ Failed to check GitHub token existence:', error);
    return false;
  }
}

export function isValidGithubToken(token: string): boolean {
  return !!token && (token.startsWith('ghp_') || token.startsWith('github_pat_')) && token.length > 20;
}

// Google Drive Client ID (override and effective getter)
export async function saveGDriveClientIdOverride(clientId: string): Promise<void> {
  log.info('🔄 Saving GDrive Client ID override, length:', clientId?.length);
  try {
    await SecureStore.setItemAsync(GDRIVE_CLIENT_ID_OVERRIDE_KEY, clientId);
    log.info('✅ GDrive Client ID override saved to SecureStore');
  } catch (secureStoreError) {
    log.warn('⚠️ SecureStore failed, falling back to AsyncStorage:', secureStoreError);
    await AsyncStorage.setItem(GDRIVE_CLIENT_ID_OVERRIDE_KEY, clientId);
    log.info('✅ GDrive Client ID override saved to AsyncStorage (fallback)');
  }
}

export async function deleteGDriveClientIdOverride(): Promise<void> {
  log.info('🔄 Deleting GDrive Client ID override...');
  try {
    await SecureStore.deleteItemAsync(GDRIVE_CLIENT_ID_OVERRIDE_KEY);
  } catch (secureStoreError) {
    log.warn('⚠️ Failed to delete from SecureStore (may not exist):', secureStoreError);
  }
  try {
    await AsyncStorage.removeItem(GDRIVE_CLIENT_ID_OVERRIDE_KEY);
  } catch (asyncStorageError) {
    log.warn('⚠️ Failed to delete from AsyncStorage (may not exist):', asyncStorageError);
  }
  log.info('✅ GDrive Client ID override deletion completed');
}

export async function getGDriveClientIdOverride(): Promise<string | null> {
  try {
    const v = await SecureStore.getItemAsync(GDRIVE_CLIENT_ID_OVERRIDE_KEY);
    if (v) return v;
    return await AsyncStorage.getItem(GDRIVE_CLIENT_ID_OVERRIDE_KEY);
  } catch (err) {
    log.warn('⚠️ Failed to read GDrive Client ID override:', err);
    return null;
  }
}

// Returns override if present; otherwise falls back to EXPO_PUBLIC_GOOGLE_API_CLIENT_ID (or null)
export async function getGDriveClientId(): Promise<string | null> {
  const override = await getGDriveClientIdOverride();
  if (override && override.length > 0) {
    log.info('✅ Using GDrive Client ID override from storage');
    return override;
  }
  const envDefault = process.env.EXPO_PUBLIC_GOOGLE_API_CLIENT_ID || null;
  if (envDefault) {
    log.info('ℹ️ Using GDrive Client ID from .env (EXPO_PUBLIC_GOOGLE_API_CLIENT_ID)');
  } else {
    log.warn('ℹ️ No GDrive Client ID override or .env default found');
  }
  return envDefault;
}

// Google Drive Tokens
export async function saveGDriveAccessToken(token: string): Promise<void> {
  log.info('🔄 Saving GDrive access token, length:', token?.length);
  try {
    await SecureStore.setItemAsync(GDRIVE_ACCESS_TOKEN_KEY, token);
  } catch (secureStoreError) {
    log.warn('⚠️ SecureStore failed, falling back to AsyncStorage:', secureStoreError);
    await AsyncStorage.setItem(GDRIVE_ACCESS_TOKEN_KEY, token);
  }
}

// Add: setGDriveAccessToken wrapper to match callers (expiresIn currently unused)
export async function setGDriveAccessToken(token: string, _expiresIn?: number): Promise<void> {
  return saveGDriveAccessToken(token);
}

export async function saveGDriveRefreshToken(token: string): Promise<void> {
  log.info('🔄 Saving GDrive refresh token, length:', token?.length);
  try {
    await SecureStore.setItemAsync(GDRIVE_REFRESH_TOKEN_KEY, token);
  } catch (secureStoreError) {
    log.warn('⚠️ SecureStore failed, falling back to AsyncStorage:', secureStoreError);
    await AsyncStorage.setItem(GDRIVE_REFRESH_TOKEN_KEY, token);
  }
}

export async function getGDriveAccessToken(): Promise<string | null> {
  try {
    const v = await SecureStore.getItemAsync(GDRIVE_ACCESS_TOKEN_KEY);
    if (v) return v;
    return await AsyncStorage.getItem(GDRIVE_ACCESS_TOKEN_KEY);
  } catch (err) {
    log.warn('⚠️ Failed to read GDrive access token:', err);
    return null;
  }
}

export async function getGDriveRefreshToken(): Promise<string | null> {
  try {
    const v = await SecureStore.getItemAsync(GDRIVE_REFRESH_TOKEN_KEY);
    if (v) return v;
    return await AsyncStorage.getItem(GDRIVE_REFRESH_TOKEN_KEY);
  } catch (err) {
    log.warn('⚠️ Failed to read GDrive refresh token:', err);
    return null;
  }
}

export async function deleteGDriveAccessToken(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(GDRIVE_ACCESS_TOKEN_KEY);
  } catch {}
  try {
    await AsyncStorage.removeItem(GDRIVE_ACCESS_TOKEN_KEY);
  } catch {}
}

export async function deleteGDriveRefreshToken(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(GDRIVE_REFRESH_TOKEN_KEY);
  } catch {}
  try {
    await AsyncStorage.removeItem(GDRIVE_REFRESH_TOKEN_KEY);
  } catch {}
}

export async function hasGDriveTokens(): Promise<boolean> {
  const [a, r] = await Promise.all([getGDriveAccessToken(), getGDriveRefreshToken()]);
  return Boolean(a || r);
}

export async function deleteGDriveTokens(): Promise<void> {
  await Promise.all([deleteGDriveAccessToken(), deleteGDriveRefreshToken()]);
}