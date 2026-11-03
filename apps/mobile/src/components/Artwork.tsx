import React from "react";
import {
  Image,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
} from "react-native";
import atlas from "../../assets/illustrations/laundry-menu-atlas-v1.png";
import hero from "../../assets/illustrations/laundry-hero-v1.png";
const source = (asset: ImageSourcePropType | string): ImageSourcePropType =>
  typeof asset === "string" ? { uri: asset } : asset;
/** One cached square image, nine equal cells. Labels are separate native text. */
export function MenuArt({
  index,
  size = 64,
}: {
  index: number;
  size?: number;
}) {
  const safe = Math.max(0, Math.min(8, Math.trunc(index)));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, overflow: "hidden" }}
    >
      <Image
        accessible={false}
        source={source(atlas)}
        resizeMode="contain"
        style={{
          position: "absolute",
          width: size * 3,
          height: size * 3,
          left: -(safe % 3) * size,
          top: -Math.floor(safe / 3) * size,
        }}
      />
    </View>
  );
}
export function HeroArt() {
  const { width, fontScale } = useWindowDimensions();
  const size = fontScale > 1.3 ? 96 : width < 380 ? 132 : 164;
  return (
    <Image
      accessible={false}
      source={source(hero)}
      resizeMode="contain"
      style={{ width: size, height: size * 1.1 }}
    />
  );
}
export const menuArtIndex: Record<string, number> = {
  services: 0,
  customers: 1,
  partners: 2,
  invoices: 3,
  payments: 4,
  expenses: 5,
  targets: 6,
  users: 7,
  audit: 8,
};
