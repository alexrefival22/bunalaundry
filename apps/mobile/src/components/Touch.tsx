import React, { useEffect, useRef, useLayoutEffect, useState } from "react";
import {
  Animated,
  Pressable,
  AccessibilityInfo,
  Platform,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
/** Small tactile feedback; no layout animation or animation of financial state. */
export function Touch({
  style,
  onPressIn,
  onPressOut,
  ...props
}: Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle> }) {
  const [scale] = useState(() => new Animated.Value(1));
  const reduced = useRef(true);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (mounted) reduced.current = value;
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (value) => {
        reduced.current = value;
        if (value) {
          scale.stopAnimation();
          scale.setValue(1);
        }
      },
    );
    return () => {
      mounted = false;
      sub.remove();
      scale.stopAnimation();
    };
  }, [scale]);
  const move = (value: number) => {
    if (!reduced.current)
      Animated.timing(scale, {
        toValue: value,
        duration: value === 1 ? 160 : 110,
        useNativeDriver: Platform.OS !== "web",
      }).start();
  };
  return (
    <AnimatedPressable
      {...props}
      style={[style, { transform: [{ scale }] }]}
      onPressIn={(e) => {
        move(0.985);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        move(1);
        onPressOut?.(e);
      }}
    />
  );
}
export function SoftScene({
  sceneKey,
  children,
}: {
  sceneKey: string;
  children: React.ReactNode;
}) {
  const [progress] = useState(() => new Animated.Value(1));
  const reduced = useRef(true);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active) reduced.current = value;
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (value) => {
        reduced.current = value;
        if (value) {
          progress.stopAnimation();
          progress.setValue(1);
        }
      },
    );
    return () => {
      active = false;
      sub.remove();
      progress.stopAnimation();
    };
  }, [progress]);
  useLayoutEffect(() => {
    if (!reduced.current) {
      progress.setValue(0);
      Animated.timing(progress, {
        toValue: 1,
        duration: 170,
        useNativeDriver: Platform.OS !== "web",
      }).start();
    }
    return () => progress.stopAnimation();
  }, [sceneKey, progress]);
  return (
    <Animated.View style={{ gap: 14, opacity: progress }}>
      {children}
    </Animated.View>
  );
}
