import { ReactNode } from 'react';
import { Modal, Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStyles } from '../lib/scale';

interface BottomSheetProps {
    visible: boolean;
    onClose: () => void;
    onShow?: () => void;
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
}

export function BottomSheet({ visible, onClose, onShow, children, style }: BottomSheetProps) {
    const insets = useSafeAreaInsets();

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            statusBarTranslucent
            navigationBarTranslucent
            onShow={onShow}
            onRequestClose={onClose}
        >
            <View style={styles.overlay}>
                <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
                <View style={[styles.sheet, { paddingBottom: insets.bottom + 16, maxHeight: '90%' }, style]}>
                    {children}
                </View>
            </View>
        </Modal>
    );
}

const styles = createStyles({
  overlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
});