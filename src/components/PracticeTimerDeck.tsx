import { Pause, Play, RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';

type TimerMode = 'countdown' | 'stopwatch';

interface PracticeTimerDeckProps {
  onClose: () => void;
}

function formatSeconds(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export function PracticeTimerDeck({ onClose }: PracticeTimerDeckProps) {
  const [mode, setMode] = useState<TimerMode>('countdown');
  const [presetSeconds, setPresetSeconds] = useState<number>(45 * 60);
  const [seconds, setSeconds] = useState<number>(45 * 60);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [customMinutes, setCustomMinutes] = useState<string>('30');

  useEffect(() => {
    if (!isRunning) return;

    const timer = window.setInterval(() => {
      setSeconds((prev) => {
        if (mode === 'stopwatch') {
          return prev + 1;
        }
        if (prev <= 1) {
          setIsRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isRunning, mode]);

  const handleModeChange = (nextMode: TimerMode) => {
    setIsRunning(false);
    setMode(nextMode);
    if (nextMode === 'stopwatch') {
      setSeconds(0);
    } else {
      setSeconds(presetSeconds);
    }
  };

  const applyPreset = (mins: number) => {
    const secs = Math.max(1, mins) * 60;
    setIsRunning(false);
    setMode('countdown');
    setPresetSeconds(secs);
    setSeconds(secs);
  };

  const handleReset = () => {
    setIsRunning(false);
    setSeconds(mode === 'stopwatch' ? 0 : presetSeconds);
  };

  const isFinished = mode === 'countdown' && seconds === 0;

  return (
    <section
      aria-label="Practice Timer"
      className="no-print bg-white border border-slate-200 rounded-xl p-4 mb-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => handleModeChange('countdown')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'countdown'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Countdown
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('stopwatch')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'stopwatch'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Stopwatch
            </button>
          </div>

          <div className="flex items-baseline gap-3">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                isFinished ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {formatSeconds(seconds)}
            </span>
            {isFinished && (
              <span className="text-xs font-semibold text-amber-700">Time Up</span>
            )}
          </div>
        </div>

        {mode === 'countdown' && (
          <div className="flex flex-wrap items-center gap-2">
            {[
              { label: '15m Topic', mins: 15 },
              { label: '45m Section', mins: 45 },
              { label: '3h Full Paper', mins: 180 },
            ].map((preset) => (
              <button
                key={preset.mins}
                type="button"
                onClick={() => applyPreset(preset.mins)}
                className={`px-3 py-1.5 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  presetSeconds === preset.mins * 60
                    ? 'border-sky-600 bg-sky-50 text-sky-900'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {preset.label}
              </button>
            ))}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = parseInt(customMinutes, 10);
                if (!Number.isNaN(parsed) && parsed > 0 && parsed <= 360) {
                  applyPreset(parsed);
                }
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="number"
                min={1}
                max={360}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                aria-label="Custom timer minutes"
                className="w-16 px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Set Min
              </button>
            </form>
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsRunning((r) => !r)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 rounded-lg hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isRunning ? (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Start</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Hide practice timer"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
