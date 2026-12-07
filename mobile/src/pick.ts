import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';
import { MAX_UPLOAD_BYTES } from '@craftiful/shared';

export type NativeFile = { uri: string; name: string; type: string };

/** Lets the owner pick a photo; returns a React Native upload object or null. */
export async function pickImage(): Promise<NativeFile | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Photos permission needed', 'Allow access to your photos to upload images.');
    return null;
  }
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
  if (result.canceled || !result.assets[0]) return null;
  const a = result.assets[0];
  if (a.fileSize && a.fileSize > MAX_UPLOAD_BYTES) {
    Alert.alert('File too large', 'Images must be 10 MB or smaller.');
    return null;
  }
  const type = a.mimeType ?? 'image/jpeg';
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(type)) {
    Alert.alert('Unsupported image', 'Use a PNG, JPG or WEBP image.');
    return null;
  }
  return { uri: a.uri, name: a.fileName ?? `photo.${type.split('/')[1]}`, type };
}
