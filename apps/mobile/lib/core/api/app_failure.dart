import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:dio/dio.dart';

enum FailureKind {
  /// No connection, or no answer in time. After a write, the server may still
  /// have done the work: refetch before offering to try again.
  connection,

  /// The server refused the input (400).
  invalid,

  /// The session ended, or the sign-in details are wrong (401).
  signedOut,

  /// Not allowed for this user (403).
  notAllowed,

  /// Gone, or never existed (404).
  notFound,

  /// The data changed, or a business rule blocked the action (409). Refetch.
  conflict,

  /// Anything else.
  server,
}

/// The only error that repositories throw.
class AppFailure implements Exception {
  const AppFailure(this.kind, {this.serverMessages = const [], this.cause});

  factory AppFailure.from(Object error) => switch (error) {
    AppFailure() => error,
    DioException(:final response?) => AppFailure(
      _kindOf(response.statusCode),
      serverMessages: _messagesIn(response.data),
      cause: error,
    ),
    DioException(
      type: DioExceptionType.connectionTimeout ||
          DioExceptionType.sendTimeout ||
          DioExceptionType.receiveTimeout ||
          DioExceptionType.connectionError,
    ) =>
      AppFailure(FailureKind.connection, cause: error),
    _ => AppFailure(FailureKind.server, cause: error),
  };

  final FailureKind kind;

  /// What the backend said. It writes these for users, in English.
  final List<String> serverMessages;

  /// The original error, for debugging.
  final Object? cause;

  /// What to show the user. Never empty.
  List<String> messages(AppLocalizations l10n) => switch (kind) {
    FailureKind.connection => [l10n.failureConnection],
    FailureKind.invalid => _serverOr(l10n.failureInvalid),
    FailureKind.signedOut => _serverOr(l10n.failureSignedOut),
    FailureKind.notAllowed => [l10n.failureNotAllowed],
    FailureKind.notFound => [l10n.failureNotFound],
    FailureKind.conflict => _serverOr(l10n.failureConflict),
    FailureKind.server => [l10n.failureServer],
  };

  List<String> _serverOr(String fallback) =>
      serverMessages.isEmpty ? [fallback] : serverMessages;

  static FailureKind _kindOf(int? status) => switch (status) {
    400 => FailureKind.invalid,
    401 => FailureKind.signedOut,
    403 => FailureKind.notAllowed,
    404 => FailureKind.notFound,
    409 => FailureKind.conflict,
    _ => FailureKind.server,
  };

  /// The backend sends `message` as one string or as a list of strings.
  static List<String> _messagesIn(Object? body) => switch (body) {
    {'message': final String message} when message.isNotEmpty => [message],
    {'message': final List<Object?> messages} =>
      messages.whereType<String>().toList(),
    _ => const [],
  };

  @override
  String toString() => 'AppFailure(${kind.name}, $serverMessages, $cause)';
}

/// Wrap every API call in a repository with this, so that callers only ever
/// see an [AppFailure].
Future<T> apiCall<T>(Future<T> Function() call) async {
  try {
    return await call();
  } on Object catch (error, stackTrace) {
    // Includes errors from reading an unexpected response.
    Error.throwWithStackTrace(AppFailure.from(error), stackTrace);
  }
}
