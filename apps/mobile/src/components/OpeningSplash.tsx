import React, { useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import logo from "../../assets/opening/buna-logo.png";

const source: ImageSourcePropType =
  typeof logo === "string" ? { uri: logo } : logo;

/** Native adaptation of the supplied logo reveal; independent of login/network. */
export function OpeningSplash() {
  const [visible, setVisible] = useState(true);
  const [reveal] = useState(() => new Animated.Value(0));
  const [word] = useState(() => new Animated.Value(0));
  const [settle] = useState(() => new Animated.Value(0.92));
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const size = Math.min(190, width * 0.46);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    let decided = false;
    let animation: Animated.CompositeAnimation | undefined;
    const showStill = () => {
      animation?.stop();
      reveal.setValue(1);
      word.setValue(1);
      settle.setValue(1);
    };
    const start = (reduced: boolean) => {
      if (!active || decided) return;
      decided = true;
      if (reduced) {
        showStill();
        return;
      }
      const native = Platform.OS !== "web";
      animation = Animated.parallel([
        Animated.timing(settle, {
          toValue: 1,
          duration: 1500,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: native,
        }),
        Animated.sequence([
          Animated.delay(200),
          Animated.timing(reveal, {
            toValue: 1,
            duration: 1350,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: native,
          }),
        ]),
        Animated.sequence([
          Animated.delay(1200),
          Animated.timing(word, {
            toValue: 1,
            duration: 650,
            useNativeDriver: native,
          }),
        ]),
      ]);
      animation.start();
    };
    // If the accessibility query is unavailable, show the static artwork.
    const fallback = setTimeout(() => start(true), 200);
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(start)
      .catch(() => start(true));
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      if (value) {
        decided = true;
        showStill();
      }
    });
    const finish = setTimeout(() => setVisible(false), 2400);
    return () => {
      active = false;
      clearTimeout(fallback);
      clearTimeout(finish);
      sub.remove();
      animation?.stop();
    };
  }, [visible, reveal, word, settle]);

  if (!visible) return null;
  return (
    <View
      style={styles.screen}
      accessibilityViewIsModal
      importantForAccessibility="yes"
    >
      <View accessible accessibilityLabel="BunaLaundry App" style={styles.identity}>
        <Animated.View
          style={{
            width: size,
            height: size * (3896 / 4096),
            overflow: "hidden",
            transform: [{ scale: settle }],
          }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Image source={source} resizeMode="contain" style={styles.logo} accessible={false} />
          <Animated.View
            style={[
              styles.cover,
              {
                transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 1.32] }) }],
              },
            ]}
          >
            <Svg width={size} height={24} viewBox="0 0 190 24" style={styles.wave}>
              <Path d="M0 0h190v12c-32 16-63 16-95 0S32-4 0 12Z" fill="white" />
            </Svg>
          </Animated.View>
        </Animated.View>
        <Animated.View style={{ opacity: word, alignItems: "center" }}>
          <Text style={styles.name}>BUNA</Text>
          <Text style={styles.laundry}>L A U N D R Y</Text>
        </Animated.View>
      </View>
      <Text style={[styles.version, { bottom: insets.bottom + 25 }]}>BunaLaundry App · 2.2</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Lewati pembuka"
        onPress={() => setVisible(false)}
        style={[styles.skip, { top: insets.top + 8 }]}
      >
        <Text style={styles.skipText}>Lewati</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, zIndex: 100, backgroundColor: "white", alignItems: "center", justifyContent: "center" },
  identity: { alignItems: "center", gap: 28 },
  logo: { width: "100%", height: "100%" },
  cover: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: "white" },
  wave: { position: "absolute", top: "100%", left: 0 },
  name: { color: "#1A315A", fontSize: 50, lineHeight: 58, fontWeight: "700", letterSpacing: 1 },
  laundry: { color: "#1A315A", fontSize: 17, fontWeight: "500", marginTop: 10 },
  version: { position: "absolute", color: "#607184", fontSize: 12 },
  skip: { position: "absolute", right: 16, minWidth: 64, minHeight: 48, alignItems: "center", justifyContent: "center" },
  skipText: { color: "#607184", fontSize: 14 },
});
