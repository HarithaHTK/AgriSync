import 'dart:async';
import 'dart:convert';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:dio/dio.dart';

/// One Server-Sent Event: its name and its JSON data.
typedef ServerEvent = ({String name, Map<String, Object?> data});

/// Calls an endpoint that answers with events while it works, and passes them
/// on as they arrive. Ends after the server's `done` event. Cancelling the
/// subscription ends the request.
///
/// The only error is an [AppFailure]: the server refused, it failed part way,
/// or the connection was lost before `done`.
Stream<ServerEvent> serverEvents(
  Dio dio,
  String path, {
  String method = 'GET',
  Object? body,
  Map<String, Object?>? query,
}) {
  final cancel = CancelToken();
  late final StreamController<ServerEvent> events;

  Future<void> run() async {
    try {
      final response = await dio.request<ResponseBody>(
        path,
        data: body,
        queryParameters: query,
        cancelToken: cancel,
        options: Options(
          method: method,
          responseType: ResponseType.stream,
          headers: {'Accept': 'text/event-stream'},
          // The server sends something at least every 15 seconds.
          receiveTimeout: const Duration(seconds: 40),
        ),
      );
      await for (final event in _parse(response.data!.stream)) {
        if (events.isClosed || cancel.isCancelled) return;
        if (event.name == 'error') {
          throw const AppFailure(FailureKind.server);
        }
        events.add(event);
        if (event.name == 'done') return;
      }
      throw const AppFailure(FailureKind.connection);
    } on Object catch (error, stackTrace) {
      if (cancel.isCancelled) return;
      events.addError(await _failure(error), stackTrace);
    } finally {
      unawaited(events.close());
    }
  }

  events = StreamController<ServerEvent>(
    onListen: () => unawaited(run()),
    onCancel: () {
      if (!cancel.isCancelled) cancel.cancel();
    },
  );
  return events.stream;
}

Stream<ServerEvent> _parse(Stream<List<int>> bytes) async* {
  var name = 'message';
  final data = StringBuffer();
  final lines = bytes
      .cast<List<int>>()
      .transform(utf8.decoder)
      .transform(const LineSplitter());
  await for (final line in lines) {
    if (line.isEmpty) {
      // A blank line ends an event. Keep-alive comments have no data.
      if (data.isNotEmpty) {
        if (jsonDecode(data.toString()) case final Map<String, Object?> json) {
          yield (name: name, data: json);
        }
      }
      name = 'message';
      data.clear();
    } else if (line.startsWith('event:')) {
      name = line.substring(6).trim();
    } else if (line.startsWith('data:')) {
      data.write(line.substring(5).trimLeft());
    }
  }
}

Future<AppFailure> _failure(Object error) async {
  if (error is DioException) {
    final response = error.response;
    // The reason is still an unread stream.
    if (response?.data case final ResponseBody body) {
      try {
        response!.data = jsonDecode(
          await utf8.decodeStream(body.stream.cast<List<int>>()),
        );
      } on Object {
        response!.data = null;
      }
    }
    return AppFailure.from(error);
  }
  if (error is AppFailure || error is FormatException || error is TypeError) {
    return AppFailure.from(error);
  }
  // The connection broke while reading.
  return AppFailure(FailureKind.connection, cause: error);
}
