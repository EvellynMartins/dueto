# App Android (Capacitor)

O APK é uma casca nativa que **abre o site publicado** (`server.url` em `frontend/capacitor.config.ts`). Deploy do site = app atualizado na hora; o APK só muda quando algo nativo muda.

| | HML | Produção |
|---|---|---|
| appId | `br.com.dueto.app.hml` | `br.com.dueto.app` |
| URL | `.../dueto/hml/` | `.../dueto/` |
| Nome | Dueto HML | Dueto |

> Estado atual: só a variante **HML** está configurada em `android/` (appId fixo no Gradle). A produção exige product flavors; ver pendências.

## Compilar o APK debug (Windows)

Pré-requisitos: **JDK 21** (o Capacitor 9 não compila com 17) e Android SDK (`platform-tools`, `platforms;android-35`, `build-tools;35.0.0`). Nesta máquina estão em `C:\Users\marti\.local\android-toolchain`.

```powershell
$t = "C:\Users\marti\.local\android-toolchain"
$env:JAVA_HOME = (Get-ChildItem "$t\jdk" -Directory -Filter "jdk-21*").FullName
$env:ANDROID_HOME = "$t\sdk"
cd frontend
npx cap sync android
cd android
"sdk.dir=$($env:ANDROID_HOME -replace '\\','/')" | Set-Content local.properties   # arquivo ignorado pelo git
.\gradlew.bat assembleDebug
# saída: android\app\build\outputs\apk\debug\app-debug.apk
```

Instalar no celular: copie o APK, abra e permita "instalar apps desconhecidos" para o app que o abriu. Para ver o log, `adb install -r app-debug.apk` com depuração USB.

## Pendências (próximos passos do `PLANO-WEB-ANDROID.md`)

- Login Google nativo (o GIS web não funciona bem em WebView) + Client ID Android com SHA-1.
- Biometria ao abrir, armazenamento seguro da sessão, status bar/splash.
- Product flavors `hml`/`prod` (appId, nome, ícone, `server.url`).
- CI: compilar APK assinado e publicar em GitHub Release para o Obtainium (keystore de release fora do git, com backup).
