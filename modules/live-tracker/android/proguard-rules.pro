# R8 full mode drops Room's no-arg constructors, which WorkManager creates reflectively.
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class androidx.work.impl.** { *; }
