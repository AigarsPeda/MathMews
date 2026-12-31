import { moderateScale } from "@/utils/scale";
import {
  AppleAuthenticationButton,
  AppleAuthenticationButtonStyle,
  AppleAuthenticationButtonType,
} from "expo-apple-authentication";
import { StyleSheet } from "react-native";

/** Render only after AuthProvider has checked native availability. */
export function AppleContinueButton({ onPress }: { onPress: () => void }) {
  return (
    <AppleAuthenticationButton
      buttonType={AppleAuthenticationButtonType.CONTINUE}
      buttonStyle={AppleAuthenticationButtonStyle.BLACK}
      cornerRadius={moderateScale(15)}
      style={styles.button}
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  button: { width: "100%", height: moderateScale(54) },
});
