# kotlinx.serialization
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**
-keepclassmembers class kotlinx.serialization.json.** { *** Companion; }
-keepclasseswithmembers class kotlinx.serialization.json.** { kotlinx.serialization.KSerializer serializer(...); }
-keep,includedescriptorclasses class hu.voxbenedicta.lifequest.**$$serializer { *; }
-keepclassmembers class hu.voxbenedicta.lifequest.** { *** Companion; }
-keepclasseswithmembers class hu.voxbenedicta.lifequest.** { kotlinx.serialization.KSerializer serializer(...); }

# 4.0: readable crash reports (CrashLog). Shrinking and optimisation stay on; only the
# renaming is off, and line numbers are kept, so a trace from a phone reads as the code.
-dontobfuscate
-keepattributes SourceFile,LineNumberTable
