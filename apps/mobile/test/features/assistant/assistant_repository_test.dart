import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/features/assistant/data/assistant_repository.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_server.dart';

AssistantMessage _said(AssistantMessageRole role, String text) =>
    AssistantMessage(role: role, text: text);

void main() {
  (AssistantRepository, FakeServer) repository(String answer) {
    final server = FakeServer([FakeServer.text(200, answer)]);
    final dio = Dio(BaseOptions(baseUrl: 'http://test'))
      ..httpClientAdapter = server;
    return (AssistantRepository(AgriSyncApi(dio), dio), server);
  }

  const done = 'event: done\ndata: {"reply":"Hello there.","toolsUsed":[]}\n\n';

  test('gives the answer so far, and says when it is reading', () async {
    final (assistant, server) = repository(
      'event: tool\ndata: {"name":"get_weather"}\n\n'
      'event: delta\ndata: {"text":"Hello "}\n\n'
      'event: delta\ndata: {"text":"there."}\n\n$done',
    );
    final answers = await assistant.ask([
      _said(AssistantMessageRole.user, 'Hi'),
    ]).toList();
    expect(answers, [
      (text: '', reading: true),
      (text: 'Hello ', reading: false),
      (text: 'Hello there.', reading: false),
      (text: 'Hello there.', reading: false),
    ]);
    expect(server.requests.single.path, '/api/assistant/chat/stream');
    expect(server.requests.single.data, {
      'messages': [
        {'role': 'user', 'text': 'Hi'},
      ],
      'client': 'MOBILE',
    });
  });

  test('sends what the server takes: 30 messages, 4,000 characters', () async {
    final (assistant, server) = repository(done);
    await assistant.ask([
      for (var i = 0; i < 20; i++) ...[
        _said(AssistantMessageRole.user, 'question $i'),
        _said(AssistantMessageRole.model, 'a' * 5000),
      ],
      _said(AssistantMessageRole.user, 'last'),
    ]).drain<void>();
    final body = server.requests.single.data as Map<String, Object?>;
    final sent = (body['messages']! as List<Object?>)
        .cast<Map<String, Object?>>();
    // The 30th from the end is an answer, which can't come first.
    expect(sent, hasLength(29));
    expect(sent.first['role'], 'user');
    expect(sent.last['text'], 'last');
    expect((sent[1]['text']! as String).length, 4000);
  });

  test('gives the brief as it is written', () async {
    String brief(String market) =>
        '{"date":"Monday, 4 March 2030",'
        '"generatedAt":"2030-03-04T02:30:00.000Z","headline":"Deliver.",'
        '"market":"$market","business":"","stocks":""}';
    final (assistant, server) = repository(
      'event: partial\ndata: ${brief('')}\n\n'
      'event: done\ndata: ${brief('Okra is short.')}\n\n',
    );
    final briefs = await assistant.brief().toList();
    expect([for (final b in briefs) b.market], ['', 'Okra is short.']);
    expect(server.requests.single.path, '/api/assistant/brief/stream');
    expect(server.requests.single.queryParameters, isEmpty);

    await assistant.brief(rewrite: true).drain<void>();
    expect(server.requests.last.queryParameters, {'refresh': 'true'});
  });
}
