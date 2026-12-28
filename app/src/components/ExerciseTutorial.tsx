import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface ExerciseTutorialProps {
  exerciseId: string;
  exerciseName: string;
}

interface StockVideo {
  url: string;
  license: string;
}

const VIDEOS = {
  biceps: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/4/44/Muscle_Strengthening_at_Home_-_Bicep_Curls.webm',
    license: 'Public Domain',
  },
  situps: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/f/f4/Muscle_Strengthening_at_Home_-_Sit-ups.webm',
    license: 'Public Domain',
  },
  legRaises: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/b/bf/Leg_raises_-_exercise_demonstration_video.webm',
    license: 'CC BY 3.0',
  },
  pushups: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/1/18/Muscle_Strengthening_at_Home_-_Push-ups.webm',
    license: 'Public Domain',
  },
  superman: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/a/a4/Muscle_Strengthening_at_Home_-_Superman.webm',
    license: 'Public Domain',
  },
  squat: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/a/ae/Muscle_Strengthening_at_Home_-_Half_squat.webm',
    license: 'Public Domain',
  },
  warmup: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/9/91/Muscle_Strengthening_at_Home_-_Toe_Lift.webm',
    license: 'Public Domain',
  },
} as const;

function pickStockVideo(exerciseId: string): StockVideo {
  switch (exerciseId) {
    case 'bicep-curl':
    case 'hammer-curl':
    case 'concentration-curl':
    case 'incline-curl':
    case 'band-curl':
    case 'isometric-curl-hold':
      return VIDEOS.biceps;
    case 'crunch':
    case 'bicycle-crunch':
    case 'russian-twist':
    case 'heel-tap':
    case 'dead-bug':
      return VIDEOS.situps;
    case 'reverse-crunch':
    case 'leg-raise':
    case 'hollow-hold':
      return VIDEOS.legRaises;
    case 'wall-pushup':
    case 'plank':
    case 'side-plank':
    case 'mountain-climber':
      return VIDEOS.pushups;
    case 'superman':
    case 'bird-dog':
    case 'glute-bridge':
      return VIDEOS.superman;
    case 'bodyweight-squat':
      return VIDEOS.squat;
    default:
      return VIDEOS.warmup;
  }
}

/**
 * Copyright-free (Public Domain / CC BY 3.0) stock exercise tutorial video player
 * sourced from Wikimedia Commons.
 */
export function ExerciseTutorial({ exerciseId, exerciseName }: ExerciseTutorialProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(true);
  const [videoError, setVideoError] = useState(false);
  const stock = pickStockVideo(exerciseId);

  useEffect(() => {
    setVideoError(false);
    setPlaying(true);
  }, [exerciseId]);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  return (
    <div className="tutorial-frame">
      <div className="tutorial-topbar">
        <span className="tutorial-pill">Video Tutorial · {stock.license}</span>
        {!videoError && (
          <button
            type="button"
            className="tutorial-toggle"
            aria-label={playing ? 'Pause tutorial video' : 'Play tutorial video'}
            onClick={togglePlay}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
            {playing ? 'Pause' : 'Play'}
          </button>
        )}
      </div>

      {videoError ? (
        <div
          style={{
            padding: '22px 12px',
            textAlign: 'center',
            fontSize: '0.82rem',
            fontWeight: 700,
            color: '#6A6180',
          }}
        >
          Video unavailable offline — follow the written cue above for {exerciseName}.
        </div>
      ) : (
        <video
          key={stock.url}
          ref={videoRef}
          src={stock.url}
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          aria-label={`Tutorial video for ${exerciseName}`}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setVideoError(true)}
          style={{
            width: '100%',
            maxHeight: 190,
            borderRadius: 12,
            background: '#2B2440',
            display: 'block',
            objectFit: 'cover',
          }}
        />
      )}
    </div>
  );
}
