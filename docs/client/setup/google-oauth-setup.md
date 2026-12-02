# Google OAuth Setup Guide

Complete guide for setting up Google OAuth authentication for À la carte across all platforms.

## 🎯 Overview

À la carte uses Google OAuth 2.0 for authentication across web and mobile platforms. The architecture uses:
- **Frontend platforms** (Android in the Flutter client, web in the admin SPA) authenticate with Google
- **Backend API** validates Google tokens and issues application JWT tokens
- **Single OAuth flow** with cross-platform compatibility

> **Known gap:** in the Flutter client only Android can sign in today (`authenticate()` is not supported by `google_sign_in_web`, and desktop has no implementation); see [client authentication](/docs/client/authentication-system.md). The web client below is what the admin SPA uses.

## 🔧 Google Cloud Console Setup

### **Step 1: Create Google Cloud Project**

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create new project or select existing project
3. Enable **Google+ API** and **OAuth2 API**

### **Step 2: Configure OAuth Consent Screen**

1. Navigate to **APIs & Services** → **OAuth consent screen**
2. Choose **External** user type (for public app)
3. **App Information:**
   - **App name**: À la carte
   - **User support email**: your-email@example.com
   - **App logo**: Upload your app icon
   - **App domain**: Your production domain
   - **Privacy policy**: Link to your privacy policy

4. **Scopes:**
   - Add `userinfo.email` scope
   - Add `userinfo.profile` scope
   - These are the **only scopes required**

5. **Test Users** (for development):
   - Add your Gmail address
   - Add test user emails for development

### **Step 3: Create OAuth 2.0 Client IDs**

#### **Web Application Client**
1. Click **Create Credentials** → **OAuth 2.0 Client ID**
2. **Application type**: Web application
3. **Name**: "À la carte Web App"
4. **Authorized JavaScript origins**:
   ```
   http://localhost:3000                    # Development
   https://yourdomain.com                   # Production
   ```
5. **Authorized redirect URIs**:
   ```
   http://localhost:3000/auth/callback      # Development
   https://yourdomain.com/auth/callback     # Production
   ```
6. **Save and copy the Client ID** (format: `123456789-abc...@apps.googleusercontent.com`)

#### **Android Application Client**
1. Click **Create Credentials** → **OAuth 2.0 Client ID**
2. **Application type**: Android
3. **Name**: "À la carte Android App"
4. **Package name**: `com.alacarte.alc_client` (release). Debug builds use `com.alacarte.alc_client.debug`: create a second Android client for it with the debug SHA-1 (see [Android OAuth setup](/docs/client/setup/android-oauth-setup.md#-expo-client-appsmobile))
5. **SHA-1 certificate fingerprint**: release keystore for the release client (see Step 4), debug keystore for the `.debug` client (Flutter: `~/.android/debug.keystore` below; Expo: `apps/mobile/android/app/debug.keystore`, see [Android OAuth setup](/docs/client/setup/android-oauth-setup.md#-expo-client-appsmobile)):
   ```bash
   # Get your Flutter debug SHA-1 fingerprint
   keytool -list -v -alias androiddebugkey -keystore ~/.android/debug.keystore -storepass android -keypass android
   
   # Look for: SHA1: AA:BB:CC:DD:EE:FF...
   ```
6. **Save the Android Client ID**

### **Step 4: Get Release SHA-1 (For Production)**
```bash
# For production releases, you'll also need the release keystore SHA-1
keytool -list -v -alias your-release-alias -keystore path/to/release.keystore
```

## 🛠️ Backend Configuration

### **Environment Variables**
```bash
# In your Cloud Run environment variables
GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com

# Example:
GOOGLE_CLIENT_ID=123456789-abcdefghijk.apps.googleusercontent.com
```

### **Validation Architecture**
The backend validates all tokens (from web and Android) against the **web client ID**:

```go
// Backend accepts tokens with web client audience
if tokenInfo.Audience != clientID {
    return nil, fmt.Errorf("token audience mismatch")
}
```

This works because Android uses `serverClientId` to generate tokens with web client audience.

## 📱 Frontend Configuration

### **App Configuration**
Set the web client ID in `legacy/client-flutter/.env` (read via dotenv; `AppConfig.googleWebClientId` returns it):
```bash
GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
```

### **Google Sign-In Service**
```dart
// lib/services/auth_service.dart (google_sign_in ^7.2.0)
await GoogleSignIn.instance.initialize(
  // Use web client ID as serverClientId for backend compatibility
  serverClientId: AppConfig.googleWebClientId,
);
```
See [Client Authentication System](/docs/client/authentication-system.md) for the full flow.

## 🚀 Authentication Flow

### **Complete OAuth Flow**
```
1. User taps "Continue with Google" in app
2. Google shows the native sign-in UI (Android; web sign-in in the Flutter client is a known gap)
3. User authenticates with Google account
4. Google returns ID token + access token to app
5. App sends tokens to backend: POST /auth/google
6. Backend validates token with Google's tokeninfo API
7. Backend extracts complete profile data from JWT payload
8. Backend creates/updates user with Google profile data
9. Backend returns application JWT token
10. App stores JWT and navigates to main interface
```

### **Cross-Platform Token Flow**
```
Android App (uses Android client for UI, web client for backend)
    ↓ Google OAuth with serverClientId
    ↓ Tokens have web client audience
    ↓ Sends to backend
Backend (validates against web client)
    ✅ Validates successfully

Admin SPA (uses web client directly via Google Identity Services)
    ↓ Google OAuth 
    ↓ Tokens have web client audience
    ↓ Sends to backend  
Backend (validates against web client)
    ✅ Validates successfully
```

## 🔧 Development Setup

### **Prerequisites**
1. **Google Cloud Console** project with OAuth clients configured
2. **Android Development**: SHA-1 certificate fingerprint added to Android client
3. **Backend Deployed**: Cloud Run with Google OAuth environment variables
4. **Frontend Dependencies**: `google_sign_in` package installed

### **Local Development**
```bash
# 1. Clone and setup backend (if not already deployed)
cd legacy/api-go
go mod tidy
go run main.go
# Should show: "🔐 Google OAuth enabled"

# 2. Setup frontend
cd legacy/client-flutter
flutter pub get
flutter run -d android  # For Android testing (the only target that can sign in)
flutter run -d chrome   # UI work only: Flutter web cannot sign in today
```

### **Testing OAuth Flow**
1. **Android**: Native Google sign-in dialog
2. **Web (Flutter)**: sign-in not working today (known gap); the admin SPA signs in with Google Identity Services
3. **Backend**: Validates tokens and returns user profile
4. **Success**: Navigate to profile setup or main app

## 🔍 Troubleshooting

### **Common Issues**

#### **Android: ApiException: 10**
- **Cause**: Android client not configured in Google Console
- **Solution**: Add Android client with correct package name + SHA-1

#### **Web: OAuth Error**  
- **Cause**: Authorized origins not configured
- **Solution**: Add your domain to authorized JavaScript origins

#### **Backend: Token audience mismatch**
- **Cause**: Web client ID mismatch between frontend and backend
- **Solution**: Ensure the same client ID in `legacy/client-flutter/.env` (`GOOGLE_CLIENT_ID`) and the backend environment

#### **Backend: Invalid token**
- **Cause**: Google OAuth consent screen not published or scopes missing
- **Solution**: Publish consent screen and verify email/profile scopes

### **Debug Information**

#### **Backend Logs**
```bash
# Successful OAuth
🔐 Google OAuth enabled
   • OAuth endpoint: /auth/google
   • Token validation: Google API servers
   • Client ID: your-web-client-id.apps.googleusercontent.com

# Failed authentication
{"error": "Invalid Google ID token or missing profile data"}
```

#### **Frontend Debugging**
In debug builds `auth_service.dart` prints each sign-in step to the `flutter run` console.

## 📈 Production Deployment

### **Backend (Cloud Run)**
- **✅ Deployed**: Production Google OAuth validation
- **✅ Environment**: Google Client ID and secret configured
- **✅ Database**: Postgres with complete OAuth user schema
- **✅ Security**: Real token validation with fail-fast architecture

### **Frontend Deployment**

#### **Web Application**
```bash
# Build for production
flutter build web --release

# Deploy to your hosting platform
# Ensure authorized origins include your production domain
```

#### **Android Application**
```bash
# Build release APK
flutter build apk --release

# Or build app bundle for Google Play
flutter build appbundle --release

# Note: Update Android client SHA-1 with release keystore fingerprint
```

## 🔒 Security Considerations

### **What's Safe to Expose**
- ✅ **Google Web Client ID**: Safe to embed in frontend code
- ✅ **Package Names**: Public in app stores anyway
- ✅ **OAuth Scopes**: Publicly visible in consent screen

### **What Must Stay Secret**
- ❌ **Google Client Secret**: Only in backend environment variables
- ❌ **JWT Signing Key**: Backend-only secret for token generation
- ❌ **Database Credentials**: Secure backend environment only

### **Security Benefits**
- **Multi-layer validation**: Google validation + audience verification
- **Short-lived tokens**: Google tokens expire automatically
- **Fail-fast architecture**: Invalid tokens rejected immediately
- **Privacy-first model**: User data protection built-in

## 🎯 Next Steps

### **For New Developers**
1. **Google Console**: Set up OAuth clients following this guide
2. **Environment Setup**: Configure the client ID in `legacy/client-flutter/.env`
3. **Test Authentication**: Verify OAuth flow on your platform
4. **Profile Completion**: Test display name setup workflow

### **For Production Deployment**
1. **Update Client IDs**: Replace placeholder IDs with production values
2. **Configure Domains**: Add production domains to authorized origins
3. **Release Certificates**: Add production SHA-1 to Android client
4. **Monitor**: Set up OAuth success/failure monitoring

The Google OAuth implementation provides enterprise-grade authentication security while maintaining a seamless user experience across all platforms.

---

**Google OAuth 2.0 Implementation**  
*Secure, scalable, cross-platform authentication*
