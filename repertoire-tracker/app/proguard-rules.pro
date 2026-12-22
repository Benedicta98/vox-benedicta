# kotlinx.serialization
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**
-keepclassmembers class kotlinx.serialization.json.** { *** Companion; }
-keepclasseswithmembers class kotlinx.serialization.json.** { kotlinx.serialization.KSerializer serializer(...); }
-keep,includedescriptorclasses class hu.voxbenedicta.repertoire.**$$serializer { *; }
-keepclassmembers class hu.voxbenedicta.repertoire.** { *** Companion; }
-keepclasseswithmembers class hu.voxbenedicta.repertoire.** { kotlinx.serialization.KSerializer serializer(...); }

# 5.0.1: readable crash reports (CrashLog). Shrinking and optimisation stay on; only the
# renaming is off, and line numbers are kept, so a trace from a phone reads as the code.
-dontobfuscate
-keepattributes SourceFile,LineNumberTable

# 6.0: the engraved score page talks to the app through these methods.
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
