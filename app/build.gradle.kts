plugins { java }
repositories { mavenCentral() }
dependencies { implementation("com.google.guava:guava:32.0.0-jre"); implementation("org.slf4j:slf4j-api:2.0.9"); implementation("com.squareup.okhttp3:okhttp:4.9.3"); testImplementation("junit:junit:4.13.2") }
java { toolchain { languageVersion = JavaLanguageVersion.of(21) } }
