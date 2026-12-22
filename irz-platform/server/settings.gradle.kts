rootProject.name = "irz-server"

dependencyResolutionManagement {
    repositories { mavenCentral() }
}

// The music-pedagogical core of the Repertoire Tracker app: pure Kotlin, used here as it is.
include(":domain")
project(":domain").projectDir = file(providers.environmentVariable("IRZ_DOMAIN_DIR").getOrElse("../../repertoire-tracker/core/domain"))
