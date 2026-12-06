import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// Grey shapes in place of list rows on the first load. They don't move.
class LoadingRows extends StatelessWidget {
  const LoadingRows({this.count = 4, super.key});

  final int count;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: AppLocalizations.of(context).loading,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < count; i++) ...[
            if (i > 0) const Divider(),
            ColoredBox(
              color: context.colors.surface,
              child: const Padding(
                padding: EdgeInsets.all(Space.screen),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: Space.md,
                  children: [_Bar(width: 0.4), _Bar(width: 0.7)],
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _Bar extends StatelessWidget {
  const _Bar({required this.width});

  /// Share of the row's width.
  final double width;

  @override
  Widget build(BuildContext context) {
    return FractionallySizedBox(
      alignment: Alignment.centerLeft,
      widthFactor: width,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: context.colors.border,
          borderRadius: Corners.control,
        ),
        child: const SizedBox(height: Space.lg, width: double.infinity),
      ),
    );
  }
}
