# HIKER PRO R8 rules (release builds).
#
# React Native, Reanimated/Worklets, react-native-iap and the transistorsoft
# location SDK bring their own rules (consumer rules in their AARs).
# The rules below cover our own code and libraries whose native (C++/JNI)
# side looks Java classes up by name, so they must keep their names.

# Our own native modules, share module and tracking service (small)
-keep class com.hikerpro.** { *; }

# Nitro modules (react-native-iap): C++ finds these classes by name
-keep class com.margelo.nitro.** { *; }
-keep @androidx.annotation.Keep class * { *; }

# Libraries with C++ (Fabric) parts and no consumer rules
-keep class com.swmansion.** { *; }
-keep class com.th3rdwave.safeareacontext.** { *; }

# Fabric/TurboModule codegen classes generated for libraries
-keep class com.facebook.react.viewmanagers.** { *; }
-keep class com.facebook.fbreact.specs.** { *; }

# Old bridge libraries (camera, sqlite, sensors, location): keep their
# ReactMethods / ReactProps; RN's rules already keep NativeModule members.
-keep class org.reactnative.** { *; }
-keep class com.google.android.cameraview.** { *; }
-keep class org.pgsqlite.** { *; }
-keep class com.sensors.** { *; }
-keep class com.agontuk.RNFusedLocation.** { *; }

-dontwarn com.google.android.gms.**
-dontwarn org.reactnative.**
-dontwarn com.facebook.**
