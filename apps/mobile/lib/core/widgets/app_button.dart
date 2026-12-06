import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:material_ui/material_ui.dart';

enum _Kind { primary, secondary, danger }

/// A full-width button. Use at most one [AppButton.primary] on a screen.
class AppButton extends StatelessWidget {
  /// The main action.
  const AppButton.primary({
    required this.label,
    required this.onPressed,
    this.busy = false,
    super.key,
  }) : _kind = _Kind.primary;

  /// Any other action.
  const AppButton.secondary({
    required this.label,
    required this.onPressed,
    this.busy = false,
    super.key,
  }) : _kind = _Kind.secondary;

  /// Cancels or removes something. Confirm before doing it.
  const AppButton.danger({
    required this.label,
    required this.onPressed,
    this.busy = false,
    super.key,
  }) : _kind = _Kind.danger;

  /// A verb: "Send request", not "OK".
  final String label;

  final VoidCallback? onPressed;

  /// Shows a spinner and ignores taps while the action runs.
  final bool busy;

  final _Kind _kind;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final action = busy ? null : onPressed;
    final child = Row(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (busy) ...[
          SizedBox.square(
            dimension: Sizes.spinner,
            child: CircularProgressIndicator(
              strokeWidth: 2,
              color: colors.textMuted,
            ),
          ),
          const SizedBox(width: Space.md),
        ],
        Flexible(child: Text(label, textAlign: TextAlign.center)),
      ],
    );

    return switch (_kind) {
      _Kind.primary => FilledButton(onPressed: action, child: child),
      _Kind.secondary => OutlinedButton(onPressed: action, child: child),
      _Kind.danger => OutlinedButton(
        onPressed: action,
        style: OutlinedButton.styleFrom(foregroundColor: colors.danger.text),
        child: child,
      ),
    };
  }
}
