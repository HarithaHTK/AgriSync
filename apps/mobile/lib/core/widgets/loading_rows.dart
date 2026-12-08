import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/row_group.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// Grey shapes in place of list rows on the first load. They don't move.
class LoadingRows extends StatelessWidget {
  const LoadingRows({this.count = 4, this.inset = true, super.key});

  final int count;

  /// As in [RowGroup].
  final bool inset;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: AppLocalizations.of(context).loading,
      child: RowGroup(
        inset: inset,
        children: [
          for (var i = 0; i < count; i++)
            const Padding(
              padding: EdgeInsets.all(Space.lg),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: Space.md,
                children: [_Bar(width: 0.4), _Bar(width: 0.7)],
              ),
            ),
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
          borderRadius: Corners.chip,
        ),
        child: const SizedBox(height: Space.lg, width: double.infinity),
      ),
    );
  }
}
