import { type ReactNode, createContext, use, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';
import { radius, spacing, typography, useTheme } from '../tokens';

/** Flow 2: "Expense added · Undo" stays 5 s. */
export const TOAST_DURATION_MS = 5000;

export type ToastOptions = {
  message: string;
  icon?: IconName;
  action?: { label: string; onPress: () => void };
};

type ToastProps = ToastOptions & { onDismiss: () => void };

/** Dark pill with an optional action (Runa_v1.pen component "Toast · Undo"). */
export function Toast({ message, icon = 'circle-check', action, onDismiss }: ToastProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.toast,
        !action && styles.toastNoAction,
        { backgroundColor: colors.toastBg, shadowColor: colors.shadow },
      ]}
    >
      <Icon name={icon} size={19} color={colors.toastIcon} />
      <Text
        accessibilityRole="alert"
        style={[typography.callout, styles.message, { color: colors.toastText }]}
      >
        {message}
      </Text>
      {action && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          hitSlop={spacing.md}
          onPress={() => {
            action.onPress();
            onDismiss();
          }}
          style={[styles.action, { backgroundColor: colors.toastActionBg }]}
        >
          <Text style={[styles.actionLabel, { color: colors.toastAction }]}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

type ToastApi = {
  /** Shows a toast, replacing the current one. */
  show(options: ToastOptions): void;
  hide(): void;
};

const ToastContext = createContext<ToastApi | null>(null);

type Host = (toast: ToastOptions | null) => void;
/**
 * Mounted providers, newest last. A toast goes to the newest one: a sheet with its own provider
 * (To confirm) shows toasts raised by screens closing over it, which the root's would hide behind.
 */
const hosts: Host[] = [];

export function useToast(): ToastApi {
  const api = use(ToastContext);
  if (!api) throw new Error('useToast must be used inside <ToastProvider>');
  return api;
}

type ToastProviderProps = {
  children: ReactNode;
  /** Distance above the bottom safe area, so the toast clears the tab bar. */
  bottomOffset?: number;
};

type Current = ToastOptions & { id: number };

/** Hosts one toast at a time, above the tab bar (Runa_v1.pen, Flow 2 "Row deleted"). */
export function ToastProvider({ children, bottomOffset = 64 }: ToastProviderProps) {
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState<Current | null>(null);
  const shown = useRef<ToastOptions | null>(null);

  useEffect(() => {
    shown.current = current;
    if (!current) return;
    AccessibilityInfo.announceForAccessibility(current.message);
    const timer = setTimeout(() => setCurrent(null), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [current]);

  useEffect(() => {
    const host: Host = (toast) =>
      setCurrent((prev) => (toast ? { ...toast, id: (prev?.id ?? 0) + 1 } : null));
    hosts.push(host);
    return () => {
      hosts.splice(hosts.indexOf(host), 1);
      // A sheet closing hands its toast on, so Undo stays reachable.
      if (shown.current) hosts.at(-1)?.(shown.current);
    };
  }, []);

  const api: ToastApi = {
    show: (options) => hosts.at(-1)?.(options),
    hide: () => hosts.at(-1)?.(null),
  };

  return (
    <ToastContext value={api}>
      {children}
      <View
        pointerEvents="box-none"
        style={[styles.host, { bottom: insets.bottom + bottomOffset }]}
      >
        {current && (
          <Animated.View key={current.id} entering={FadeInDown} exiting={FadeOutDown}>
            <Toast {...current} onDismiss={() => setCurrent(null)} />
          </Animated.View>
        )}
      </View>
    </ToastContext>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: spacing.gutter,
    right: spacing.gutter,
    alignItems: 'center',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 44,
    paddingLeft: spacing.gutter,
    paddingRight: spacing.md,
    borderRadius: radius.toast,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 1,
    shadowRadius: 10,
  },
  toastNoAction: {
    paddingRight: spacing.gutter,
  },
  message: {
    flexShrink: 1,
    paddingVertical: spacing.lg,
  },
  action: {
    justifyContent: 'center',
    minHeight: 30,
    paddingHorizontal: spacing.xl,
    borderRadius: 15,
  },
  actionLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
});
