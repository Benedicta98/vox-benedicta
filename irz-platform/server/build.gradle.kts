plugins {
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.kotlin.serialization)
    application
}

// The shared module keeps its own Android build directory; this build writes elsewhere.
project(":domain").layout.buildDirectory = layout.buildDirectory.dir("domain")

java {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
}

kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}

application {
    mainClass.set("hu.voxbenedicta.irz.MainKt")
    applicationName = "irz"
}


dependencies {
    implementation(project(":domain"))
    implementation(libs.ktor.server.core)
    implementation(libs.ktor.server.cio)
    implementation(libs.ktor.server.content.negotiation)
    implementation(libs.ktor.serialization.json)
    implementation(libs.ktor.server.compression)
    implementation(libs.ktor.server.partial.content)
    implementation(libs.ktor.server.status.pages)
    implementation(libs.postgres)
    implementation(libs.hikari)
    implementation(libs.bouncycastle)
    implementation(libs.logback)
    implementation(libs.anthropic)

    testImplementation(libs.junit)
    testImplementation(libs.ktor.server.test.host)
    testImplementation(libs.embedded.postgres)
    testRuntimeOnly(libs.embedded.postgres.linux)
    testRuntimeOnly(libs.embedded.postgres.windows)
    testRuntimeOnly(libs.embedded.postgres.mac)
}

tasks.test {
    maxHeapSize = "1g"
    maxParallelForks = 2
    testLogging { events("failed"); exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL }
}

/** The whole server with a local database under build/dev, for trying things out: no Docker needed. */
tasks.register<JavaExec>("dev") {
    group = "application"
    classpath = sourceSets["test"].runtimeClasspath
    mainClass.set("hu.voxbenedicta.irz.DevKt")
    standardInput = System.`in`
}
