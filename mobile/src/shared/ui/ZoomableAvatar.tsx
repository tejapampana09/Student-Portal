import { useState } from 'react';
import { Image, Modal, Pressable, TouchableOpacity, useWindowDimensions, type ImageSourcePropType, type ImageStyle, type StyleProp } from 'react-native';
import { createStyles } from '../lib/scale';
import { Text } from './Text';

interface ZoomableAvatarProps {
    source: ImageSourcePropType;
    style?: StyleProp<ImageStyle>;
    caption?: string;
}

export function ZoomableAvatar({ source, style, caption }: ZoomableAvatarProps) {
    const [visible, setVisible] = useState(false);
    const { width } = useWindowDimensions();
    const size = width * 0.8;

    return (
        <>
            <TouchableOpacity activeOpacity={0.8} onPress={() => setVisible(true)} accessibilityLabel={caption ? `Enlarge photo of ${caption}` : 'Enlarge photo'}>
                <Image source={source} style={style} />
            </TouchableOpacity>
            <Modal
                visible={visible}
                transparent
                animationType="fade"
                statusBarTranslucent
                onRequestClose={() => setVisible(false)}
            >
                <Pressable style={styles.backdrop} onPress={() => setVisible(false)}>
                    <Image
                        source={source}
                        style={[styles.largeImage, { width: size, height: size }]}
                        resizeMode="cover"
                    />
                    {caption ? <Text style={styles.caption}>{caption}</Text> : null}
                </Pressable>
            </Modal>
        </>
    );
}

const styles = createStyles({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.85)', justifyContent: 'center', alignItems: 'center' },
  largeImage: { borderRadius: 20 },
  caption: { marginTop: 16, fontSize: 16, fontWeight: '800', color: '#FFF', textAlign: 'center' },
});