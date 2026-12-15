import React from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { auth } from '../firebaseConfig';
import { GLAMBOT_URL } from '../config';

// Module 4 (Glam Bot) runs as its own FastAPI service (port 8001) and serves its chat UI.
// We embed it and pass the signed-in Firebase uid so chat history is per user.
export default function GlamBotScreen() {
  const uid = auth.currentUser?.uid || 'guest';
  const uri = `${GLAMBOT_URL}/?userId=${encodeURIComponent(uid)}`;

  if (Platform.OS === 'web') {
    return (
      <View style={styles.container}>
        {React.createElement('iframe', {
          src: uri,
          title: 'Glam Bot',
          allow: 'microphone; camera',
          style: { border: 0, width: '100%', height: '100%' },
        })}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <WebView
        source={{ uri }}
        originWhitelist={['*']}
        startInLoadingState
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        javaScriptEnabled
        renderLoading={() => <ActivityIndicator style={styles.loader} size="large" color="#5C4A42" />}
        renderError={() => (
          <View style={styles.error}>
            <Text style={styles.errorTitle}>Glam Bot is offline</Text>
            <Text style={styles.errorText}>
              Start the Module 4 service (uvicorn main:app --port 8001) and make sure
              EXPO_PUBLIC_HOST points to your PC.
            </Text>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FBF1EA' },
  loader: { position: 'absolute', top: '45%', alignSelf: 'center' },
  error: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  errorTitle: { fontSize: 18, fontWeight: '700', color: '#5C4A42', marginBottom: 8 },
  errorText: { textAlign: 'center', color: '#5C4A42' },
});
