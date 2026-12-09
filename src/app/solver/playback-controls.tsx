export function PlaybackControls({ position, length, seek }: {
  position: number;
  length: number;
  seek: (position: number) => void;
}) {
  return <div className="step-controls">
    <button type="button" onClick={() => seek(position - 1)} disabled={position === 0} data-testid="previous-step-button">← 前へ</button>
    <button type="button" onClick={() => seek(position + 1)} disabled={position >= length} data-testid="next-step-button">次へ →</button>
  </div>;
}
