import { requireOptionalNativeModule } from 'expo';

export interface TrackerStatus {
  batteryUnrestricted: boolean;
  exactAlarms: boolean;
  notificationsEnabled: boolean;
  serviceRunning: boolean;
  lastPoll: number;
  lastError: string;
  liveCount: number;
  nextBriefing: number;
}

export interface MutedEvent {
  key: string;
  sport: string;
  league: string;
  id: string;
  label: string;
  date: number;
}

interface Native {
  setConfig(json: string): Promise<void>;
  syncNow(): Promise<void>;
  getStatus(): Promise<TrackerStatus>;
  openBatterySettings(): void;
  openExactAlarmSettings(): void;
  testNotification(): Promise<void>;
  testBriefing(): Promise<void>;
  getMuted(): Promise<MutedEvent[]>;
  unmute(key: string): Promise<void>;
  mute(sport: string, league: string, id: string, label: string, date: number): Promise<void>;
  highlightLeagues(): string[];
  getHighlights(key: string): Promise<string>;
  findHighlights(game: string): Promise<string>;
}

export default requireOptionalNativeModule<Native>('LiveTracker');
