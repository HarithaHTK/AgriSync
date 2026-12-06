import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Read on first use, so tests and screens without data run without it.
final appConfigProvider = Provider<AppConfig>(
  (ref) => AppConfig.parse(
    apiBaseUrl: const String.fromEnvironment('API_BASE_URL'),
    requireHttps: kReleaseMode,
  ),
);

/// Build-time settings, passed with `--dart-define`.
class AppConfig {
  const AppConfig({required this.apiBaseUrl});

  /// Checks the settings, so a wrong build fails with a clear message.
  factory AppConfig.parse({
    required String apiBaseUrl,
    required bool requireHttps,
  }) {
    final uri = Uri.tryParse(apiBaseUrl);
    if (uri == null || !uri.isScheme('http') && !uri.isScheme('https')) {
      throw StateError(
        'Set API_BASE_URL, e.g. '
        '--dart-define=API_BASE_URL=http://10.0.2.2:3001',
      );
    }
    if (uri.path.isNotEmpty && uri.path != '/') {
      throw StateError(
        'API_BASE_URL must not have a path: the API client adds /api.',
      );
    }
    if (requireHttps && !uri.isScheme('https')) {
      throw StateError('Release builds need an https API_BASE_URL.');
    }
    return AppConfig(apiBaseUrl: uri);
  }

  final Uri apiBaseUrl;
}
