import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/server_events.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_server.dart';

void main() {
  Dio dioFor(ResponseBody Function(RequestOptions) answer) =>
      Dio(BaseOptions(baseUrl: 'http://test'))
        ..httpClientAdapter = FakeServer([answer]);

  /// Sends [text] in pieces of [size] bytes, so events and letters are split.
  ResponseBody Function(RequestOptions) inPieces(String text, int size) => (_) {
    final bytes = utf8.encode(text);
    return ResponseBody(
      Stream.fromIterable([
        for (var i = 0; i < bytes.length; i += size)
          Uint8List.sublistView(
            bytes,
            i,
            i + size > bytes.length ? bytes.length : i + size,
          ),
      ]),
      200,
    );
  };

  Matcher failure(FailureKind kind) =>
      emitsError(isA<AppFailure>().having((f) => f.kind, 'kind', kind));

  test('reads events however they are split, and skips comments', () async {
    const body =
        ': ping\n\n'
        'event: delta\ndata: {"text":"අද "}\n\n'
        'event: tool\r\ndata: {"name":"get_weather"}\r\n\r\n'
        'event: done\ndata: {"reply":"අද"}\n\n';
    for (final size in [1, 7, 1000]) {
      final events = await serverEvents(
        dioFor(inPieces(body, size)),
        '/x',
      ).toList();
      expect([for (final e in events) e.name], ['delta', 'tool', 'done']);
      expect(events.first.data['text'], 'අද ');
    }
  });

  test('a refusal carries the reason', () {
    final dio = dioFor(FakeServer.json(400, {'message': 'Too long.'}));
    expect(
      serverEvents(dio, '/x', method: 'POST'),
      emitsError(
        isA<AppFailure>()
            .having((f) => f.kind, 'kind', FailureKind.invalid)
            .having((f) => f.serverMessages, 'messages', ['Too long.']),
      ),
    );
  });

  test('a failure part way ends it', () {
    final dio = dioFor(
      inPieces(
        'event: delta\ndata: {}\n\nevent: error\ndata: {"message":"no"}\n\n',
        9,
      ),
    );
    expect(
      serverEvents(dio, '/x'),
      emitsInOrder([anything, failure(FailureKind.server), emitsDone]),
    );
  });

  test('ending without "done" is a lost connection', () {
    final dio = dioFor(inPieces('event: delta\ndata: {}\n\n', 9));
    expect(
      serverEvents(dio, '/x'),
      emitsInOrder([anything, failure(FailureKind.connection), emitsDone]),
    );
  });

  test('so is an error while reading', () {
    final dio = dioFor(
      (_) => ResponseBody(Stream.error(StateError('socket closed')), 200),
    );
    expect(serverEvents(dio, '/x'), failure(FailureKind.connection));
  });

  test('cancelling ends the request', () async {
    final bytes = StreamController<Uint8List>();
    final server = FakeServer([(_) => ResponseBody(bytes.stream, 200)]);
    final dio = Dio(BaseOptions(baseUrl: 'http://test'))
      ..httpClientAdapter = server;
    final subscription = serverEvents(dio, '/x').listen((_) {});
    await pumpEventQueue();
    await subscription.cancel();
    expect(server.requests.single.cancelToken!.isCancelled, isTrue);
    await bytes.close();
  });
}
