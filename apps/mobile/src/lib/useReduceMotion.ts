import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Whether the phone asks for less movement. False until it has answered. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (on) => {
        if (alive) setReduce(on);
      },
      () => {},
    );
    return () => {
      alive = false;
    };
  }, []);
  return reduce;
}
