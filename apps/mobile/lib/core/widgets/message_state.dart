import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/widgets.dart';

/// Shown when a list has nothing in it.
class EmptyState extends StatelessWidget {
  const EmptyState({
    required this.message,
    this.actionLabel,
    this.onAction,
    super.key,
  }) : assert(
         (actionLabel == null) == (onAction == null),
         'An action needs both a label and a callback.',
       );

  /// What is missing and how it gets here, in a sentence or two.
  final String message;

  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => _MessageState(
    message: message,
    actionLabel: actionLabel,
    onAction: onAction,
  );
}

/// Shown when loading failed.
class ErrorState extends StatelessWidget {
  const ErrorState({required this.message, required this.onRetry, super.key});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: _MessageState(
      message: message,
      actionLabel: AppLocalizations.of(context).tryAgain,
      onAction: onRetry,
    ),
  );
}

class _MessageState extends StatelessWidget {
  const _MessageState({
    required this.message,
    required this.actionLabel,
    required this.onAction,
  });

  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: Space.screen,
        vertical: Space.xl,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: Space.lg,
        children: [
          Text(message, style: AppText.body),
          if (actionLabel case final label?)
            AppButton.secondary(label: label, onPressed: onAction),
        ],
      ),
    );
  }
}
