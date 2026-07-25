import { signInWithEmailAndPassword } from "firebase/auth";
import { useState } from "react";
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity
} from "react-native";
import { auth } from "../firebaseConfig";

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert("Missing info", "Please enter both email and password.");
      return;
    }

    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      setLoading(false);
      navigation.replace("Home");
    } catch (error) {
      setLoading(false);
      let message = "Something went wrong. Please try again.";
      if (
        error.code === "auth/wrong-password" ||
        error.code === "auth/user-not-found" ||
        error.code === "auth/invalid-credential"
      ) {
        message = "Incorrect email or password.";
      }
      Alert.alert("Sign in failed", message);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Text style={styles.brand}>FitCheck</Text>
      <Text style={styles.title}>Welcome back</Text>
      <Text style={styles.subtitle}>From Design to Drip. Checked.</Text>

      <TextInput
        style={styles.input}
        placeholder="Email address"
        placeholderTextColor="#999"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
      />

      <TextInput
        style={styles.input}
        placeholder="Password"
        placeholderTextColor="#999"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
      />
<TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')}>
  <Text style={styles.link}>Forgot password?</Text>
</TouchableOpacity>
<TouchableOpacity onPress={() => navigation.navigate('PhoneLogin')}>
  <Text style={styles.link}>Sign in with phone instead</Text>
</TouchableOpacity>
      <TouchableOpacity
        style={styles.button}
        onPress={handleLogin}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>SIGN IN</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity onPress={() => navigation.navigate("Signup")}>
        <Text style={styles.link}>
          New to FitCheck?{" "}
          <Text style={styles.linkBold}>Create an account</Text>
        </Text>
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FBF1EA",
    padding: 24,
    justifyContent: "center",
  },
  brand: {
    fontSize: 20,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 24,
    color: "#3A2E2A",
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    textAlign: "center",
    color: "#3A2E2A",
  },
  subtitle: {
    fontSize: 13,
    textAlign: "center",
    color: "#7A6F6A",
    marginBottom: 28,
  },
  input: {
    backgroundColor: "#F3E7DE",
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    color: "#3A2E2A",
    marginBottom: 14,
  },
  button: {
    backgroundColor: "#5C4A42",
    borderRadius: 24,
    paddingVertical: 14,
    marginTop: 8,
    alignItems: "center",
  },
  buttonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 15,
  },
  link: {
    marginTop: 20,
    textAlign: "center",
    color: "#7A6F6A",
    fontSize: 13,
  },
  linkBold: {
    color: "#8A6D3B",
    fontWeight: "600",
  },
});
