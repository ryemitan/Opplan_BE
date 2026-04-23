export const SYSTEM_SETTING_UPDATED_EVENT = 'system.setting.updated';

export interface ISystemSettingUpdatedPayload {
  key: string;
  value: string;
}
