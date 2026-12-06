import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/l10n/generated/app_localizations_en.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_server.dart';

void main() {
  final l10n = AppLocalizationsEn();

  Future<AppFailure> failureFor(
    ResponseBody Function(RequestOptions) answer,
  ) async {
    final dio = Dio(BaseOptions(baseUrl: 'http://test'))
      ..httpClientAdapter = FakeServer([answer]);
    try {
      await apiCall(() => dio.get<dynamic>('/'));
    } on AppFailure catch (failure) {
      return failure;
    }
    fail('The call should have failed.');
  }

  Future<AppFailure> failureForStatus(int status, [Object? message]) =>
      failureFor(FakeServer.json(status, {'message': ?message}));

  for (final type in [
    DioExceptionType.connectionError,
    DioExceptionType.connectionTimeout,
    DioExceptionType.sendTimeout,
    DioExceptionType.receiveTimeout,
  ]) {
    test('${type.name} is a connection problem', () async {
      final failure = await failureFor(FakeServer.fail(type));
      expect(failure.kind, FailureKind.connection);
      expect(failure.messages(l10n), [
        "Can't reach the server. Check your connection and try again.",
      ]);
    });
  }

  test('400 shows the list of messages from the server', () async {
    final failure = await failureForStatus(400, ['One.', 'Two.']);
    expect(failure.kind, FailureKind.invalid);
    expect(failure.messages(l10n), ['One.', 'Two.']);
  });

  test('400 shows a single message from the server', () async {
    final failure = await failureForStatus(400, 'Only 80 kg is left.');
    expect(failure.messages(l10n), ['Only 80 kg is left.']);
  });

  test('401 keeps the message, which sign-in shows', () async {
    final failure = await failureForStatus(401, 'Invalid email or password.');
    expect(failure.kind, FailureKind.signedOut);
    expect(failure.messages(l10n), ['Invalid email or password.']);
  });

  test('403 and 404 use our own words', () async {
    final notAllowed = await failureForStatus(403, 'Forbidden');
    expect(notAllowed.kind, FailureKind.notAllowed);
    expect(notAllowed.messages(l10n), ["You don't have access to this."]);

    final notFound = await failureForStatus(404, 'Cannot GET /api/x');
    expect(notFound.kind, FailureKind.notFound);
    expect(notFound.messages(l10n), ['This is no longer available.']);
  });

  test('409 shows the message from the server', () async {
    final failure = await failureForStatus(409, 'Already accepted.');
    expect(failure.kind, FailureKind.conflict);
    expect(failure.messages(l10n), ['Already accepted.']);
  });

  test('5xx hides what the server said', () async {
    for (final status in [500, 502, 503]) {
      final failure = await failureForStatus(status, 'Internal server error');
      expect(failure.kind, FailureKind.server);
      expect(failure.messages(l10n), ['Something went wrong. Try again.']);
    }
  });

  test('always has something to show', () async {
    for (final status in [400, 401, 403, 404, 409, 418, 500]) {
      for (final message in [null, '', <String>[], 42]) {
        final failure = await failureForStatus(status, message);
        expect(failure.messages(l10n), hasLength(1));
        expect(failure.messages(l10n).single, isNotEmpty);
      }
    }
  });

  test('copes with an answer that is not JSON', () async {
    final failure = await failureFor(
      FakeServer.text(502, '<html>Bad gateway</html>'),
    );
    expect(failure.kind, FailureKind.server);
  });

  test('a response we cannot read is a server problem', () {
    expect(
      apiCall<void>(() async => throw ArgumentError('unexpected shape')),
      throwsA(
        isA<AppFailure>().having((f) => f.kind, 'kind', FailureKind.server),
      ),
    );
  });

  test('passes on an AppFailure as it is', () {
    const failure = AppFailure(FailureKind.conflict);
    expect(apiCall<void>(() async => throw failure), throwsA(same(failure)));
  });
}
