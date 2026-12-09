import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/widgets.dart';

/// Shown when a list has nothing in it.
class EmptyState extends StatelessWidget {
  const EmptyState({
    required this.message,
    this.icon,
    this.actionLabel,
    this.onAction,
    super.key,
  }) : assert(
         (actionLabel == null) == (onAction == null),
         'An action needs both a label and a callback.',
       );

  /// What is missing and how it gets here, in a sentence or two.
  final String message;

  /// What is missing, as its icon in the navigation.
  final IconData? icon;

  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => _MessageState(
    message: message,
    centred: true,
    icon: icon,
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
    this.centred = false,
    this.icon,
  });

  final bool centred;
  final IconData? icon;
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
          if (icon case final icon?)
            Icon(
              icon,
              size: Sizes.illustration,
              color: context.colors.textMuted,
            ),
          Text(
            message,
            style: AppText.body,
            textAlign: centred ? TextAlign.center : TextAlign.start,
          ),
          if (actionLabel case final label?)
            AppButton.secondary(label: label, onPressed: onAction),
        ],
      ),
    );
  }
}
