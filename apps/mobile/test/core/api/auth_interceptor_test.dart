import 'package:agrisync/core/api/auth_interceptor.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_server.dart';

void main() {
  Dio dioFor(FakeServer server, {String? token, List<String>? refused}) {
    final dio = Dio(BaseOptions(baseUrl: 'http://test:3001'))
      ..httpClientAdapter = server;
    dio.interceptors.add(
      AuthInterceptor(
        readToken: () async => token,
        onSignedOut: (t) async => refused?.add(t),
      ),
    );
    return dio;
  }

  test('sends the token as a bearer token', () async {
    final server = FakeServer([FakeServer.json(200, {})]);
    await dioFor(server, token: 'tok-1').get<dynamic>('/api/orders');
    expect(server.requests.single.headers['Authorization'], 'Bearer tok-1');
  });

  test('sends nothing when signed out', () async {
    final server = FakeServer([FakeServer.json(200, {})]);
    await dioFor(server).get<dynamic>('/api/market');
    expect(server.requests.single.headers, isNot(contains('Authorization')));
  });

  test('a 401 reports the token that was refused', () async {
    final refused = <String>[];
    final server = FakeServer([
      FakeServer.json(401, {'message': 'Not signed in.'}),
    ]);
    await expectLater(
      dioFor(
        server,
        token: 'tok-1',
        refused: refused,
      ).get<dynamic>('/api/orders'),
      throwsA(isA<DioException>()),
    );
    expect(refused, ['tok-1']);
  });

  test(
    'a 401 from sign-in is a wrong password, not an ended session',
    () async {
      final refused = <String>[];
      final server = FakeServer([
        FakeServer.json(401, {'message': 'Invalid email or password.'}),
      ]);
      await expectLater(
        dioFor(
          server,
          token: 'tok-1',
          refused: refused,
        ).post<dynamic>('/api/auth/login'),
        throwsA(isA<DioException>()),
      );
      expect(refused, isEmpty);
    },
  );

  test('other failures are not sign-outs', () async {
    final refused = <String>[];
    for (final status in [403, 404, 409, 500]) {
      final server = FakeServer([FakeServer.json(status, {})]);
      await expectLater(
        dioFor(
          server,
          token: 'tok-1',
          refused: refused,
        ).post<dynamic>('/api/orders'),
        throwsA(isA<DioException>()),
      );
    }
    expect(refused, isEmpty);
  });
}
