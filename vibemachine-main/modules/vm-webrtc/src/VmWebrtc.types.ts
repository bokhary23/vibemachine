import type { StyleProp, ViewStyle } from 'react-native';
import type { VadMode } from '../../../lib/vadPreference';

export type OnLoadEventPayload = {
  url: string;
};

export type ChangeEventPayload = {
  value: string;
};

export type VmWebrtcViewProps = {
  url: string;
  onLoad: (event: { nativeEvent: OnLoadEventPayload }) => void;
  style?: StyleProp<ViewStyle>;
};

export type BaseOpenAIConnectionOptions = {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  audioOutput?: 'handset' | 'speakerphone';
  voice?: string;
};

export type ToolDefinition = {
  type: 'function';
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<
      string,
      {
        type: string;
        description: string;
      }
    >;
    required: string[];
  };
};

export type OpenAIConnectionOptions = BaseOpenAIConnectionOptions & {
  instructions: string;
  toolDefinitions?: ToolDefinition[];
  vadMode?: VadMode;
};

export type OpenAIConnectionState =
  | 'new'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'failed'
  | 'closed'
  | 'completed'
  | 'unknown';

export type IdleTimeoutEventPayload = {
  reason: 'idleTimeout';
  timeoutSeconds: number;
  previousState?: OpenAIConnectionState;
  timestampMs: number;
};

export type VmWebrtcModuleEvents = {
  onChange: (params: ChangeEventPayload) => void;
  onIdleTimeout: (params: IdleTimeoutEventPayload) => void;
};
