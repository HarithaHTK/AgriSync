import 'package:agrisync/core/config/app_config.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  AppConfig parse(String url, {bool requireHttps = false}) =>
      AppConfig.parse(apiBaseUrl: url, requireHttps: requireHttps);

  test('accepts a server address', () {
    expect(parse('http://10.0.2.2:3001').apiBaseUrl.port, 3001);
    expect(
      parse('https://api.example.com', requireHttps: true).apiBaseUrl.host,
      'api.example.com',
    );
  });

  test('rejects a missing or incomplete address', () {
    expect(() => parse(''), throwsStateError);
    expect(() => parse('localhost:3001'), throwsStateError);
  });

  test('rejects a path, because the client adds /api', () {
    expect(() => parse('http://localhost:3001/api'), throwsStateError);
  });

  test('release builds need https', () {
    expect(
      () => parse('http://api.example.com', requireHttps: true),
      throwsStateError,
    );
  });
}
