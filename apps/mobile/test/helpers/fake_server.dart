import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';

/// Answers dio's requests in order, without a network. The last answer repeats.
class FakeServer implements HttpClientAdapter {
  FakeServer(this._answers);

  final List<ResponseBody Function(RequestOptions request)> _answers;
  final List<RequestOptions> requests = [];

  static ResponseBody Function(RequestOptions) json(int status, Object? body) =>
      (_) => ResponseBody.fromString(
        jsonEncode(body),
        status,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType],
        },
      );

  static ResponseBody Function(RequestOptions) text(int status, String body) =>
      (_) => ResponseBody.fromString(body, status);

  static ResponseBody Function(RequestOptions) fail(DioExceptionType type) =>
      (request) => throw DioException(requestOptions: request, type: type);

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final index = requests.length.clamp(0, _answers.length - 1);
    requests.add(options);
    return _answers[index](options);
  }

  @override
  void close({bool force = false}) {}
}
