
## How project was created

```
bunx create-expo-app@latest .
```

## Patch webrtc headers

```
Run `bun run wizard` and choose: 1) Patch WebRTC-lib headers
```

## Allow device to connect over LAN

Run this once:

```
bunx expo start --lan
```

## Refreshing your dependencies

For example after pulling new main and getting an error like "Cannot find native module"

```
bunx expo install
```

## Install new deps

```
bunx expo install X 
```

## Run ios on simulator

```
bunx expo run:ios
```

add `--device` to run on device

## Run on ios device via ad hoc distribution

### Step 1 Register new device via eas device:create

Run `eas device:create` and follow instructions


### Step 2 scan QR code on phone

And follow instructions.  Must go to settings and install provisioning profile.

### Step 3 configure eas build

```
bunx eas build:configure
```

### Step 4 run eas build

```
eas build --platform ios --profile dev_self_contained
```

## Clean build

When getting weird errors about pods, run this to rebuild pods from scratch:

```
bunx expo prebuild --clean --platform ios
bunx expo run:ios
```
