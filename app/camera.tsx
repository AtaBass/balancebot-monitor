import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Linking,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import { Screen } from '../src/components/layout/Screen';
import {
  Badge,
  Button,
  Card,
  InfoRow,
  ui,
} from '../src/components/ui/Primitives';
import { Icon } from '../src/components/ui/Icon';
import { strings as t } from '../src/i18n';
import { theme as th } from '../src/theme/tokens';

export default function Camera() {
  const wide = useWindowDimensions().width >= 1100;
  const [focused, setFocused] = useState(true);
  const [mountError, setMountError] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const requestedRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      setMountError(null);
      return () => setFocused(false);
    }, []),
  );

  useEffect(() => {
    if (
      focused &&
      permission &&
      !permission.granted &&
      permission.canAskAgain &&
      !requestedRef.current
    ) {
      requestedRef.current = true;
      void requestPermission();
    }
  }, [focused, permission, requestPermission]);

  const granted = permission?.granted === true;
  const canAskAgain = permission?.canAskAgain !== false;
  const cameraReady = granted && !mountError;

  return (
    <Screen title={t.camera.title}>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 20 }}>
        <Card style={{ flex: wide ? 2 : undefined }}>
          <View style={ui.between}>
            <Text style={ui.title}>{t.camera.viewport}</Text>
            <Badge
              label={cameraReady ? t.camera.active : t.camera.inactive}
              muted={!cameraReady}
            />
          </View>

          {!permission ? (
            <View style={styles.viewport}>
              <View style={styles.target}>
                <Icon name="camera" size={44} color={th.colors.muted} />
              </View>
              <Text style={ui.body}>{t.camera.checking}</Text>
            </View>
          ) : cameraReady ? (
            <>
              <View style={styles.previewFrame}>
                {focused && (
                  <CameraView
                    style={styles.camera}
                    facing="back"
                    onMountError={() => setMountError(t.camera.mountError)}
                  />
                )}
              </View>
              <Text style={ui.label}>{t.camera.trackingPending}</Text>
            </>
          ) : granted && mountError ? (
            <View style={styles.viewport}>
              <View style={styles.target}>
                <Icon name="camera" size={44} color={th.colors.error} />
              </View>
              <Text
                accessibilityRole="alert"
                style={[ui.body, { textAlign: 'center', color: th.colors.error }]}
              >
                {mountError}
              </Text>
            </View>
          ) : (
            <View style={styles.viewport}>
              <View style={styles.target}>
                <Icon name="camera" size={44} color={th.colors.accent} />
              </View>
              <Text style={ui.title}>{t.camera.permissionRequired}</Text>
              <Text style={[ui.body, { textAlign: 'center', maxWidth: 360 }]}>
                {canAskAgain
                  ? t.camera.permissionBody
                  : t.camera.deniedPermanent}
              </Text>
              {canAskAgain ? (
                <Button
                  label={t.camera.requestPermission}
                  onPress={() => void requestPermission()}
                />
              ) : (
                <Button
                  secondary
                  label={t.camera.openSettings}
                  onPress={() => void Linking.openSettings()}
                />
              )}
            </View>
          )}
        </Card>

        <View style={{ flex: wide ? 1 : undefined, gap: 20 }}>
          <Card>
            <Text style={ui.title}>{t.camera.tracking}</Text>
            <InfoRow label={t.monitor.motion} value={t.common.unknown} />
            <InfoRow
              label={t.camera.calibration}
              value={t.camera.uncalibrated}
            />
            <Badge label={t.camera.waiting} muted />
          </Card>
          <Card>
            <Icon name="angle" color={th.colors.warning} />
            <Text style={ui.title}>{t.camera.precision}</Text>
            <Text style={ui.body}>{t.camera.limit}</Text>
          </Card>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  viewport: {
    minHeight: 360,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    backgroundColor: th.colors.background,
    borderRadius: th.radius.sm,
    padding: 24,
  },
  previewFrame: {
    minHeight: 360,
    height: 360,
    borderRadius: th.radius.sm,
    overflow: 'hidden',
    backgroundColor: th.colors.background,
  },
  camera: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  target: {
    width: 100,
    height: 100,
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: th.colors.border,
    borderWidth: 1,
    borderRadius: 24,
  },
});
