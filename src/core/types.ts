export type Mode = 'reply' | 'report' | 'dry-run';

export type InstallSettings = {
  mode: Mode;
  customFooter: string;
  allowDomains: string[];
  denyDomains: string[];
  repliesPerHour: number;
};
