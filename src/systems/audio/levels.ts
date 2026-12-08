export interface AudioLevels {
  bass: number;
  mid: number;
  high: number;
  level: number;
}

export const SILENT_LEVELS: AudioLevels = {
  bass: 0,
  mid: 0,
  high: 0,
  level: 0,
};
