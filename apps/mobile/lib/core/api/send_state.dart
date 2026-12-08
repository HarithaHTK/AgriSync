import 'package:agrisync/core/api/app_failure.dart';

/// A form being sent.
class SendState {
  const SendState({this.busy = false, this.failure});

  final bool busy;

  /// Why the last attempt failed. Cleared when the next one starts.
  final AppFailure? failure;
}
