import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:material_ui/material_ui.dart';

/// A person, as the first letters of their first and last names.
class InitialsAvatar extends StatelessWidget {
  const InitialsAvatar({
    required this.firstName,
    required this.lastName,
    this.size = Sizes.avatar,
    super.key,
  });

  final String firstName;
  final String lastName;

  /// The circle's diameter.
  final double size;

  /// Whole characters, so a Sinhala or Tamil letter keeps its marks.
  String get _initials => [firstName, lastName]
      .map((name) => name.trim())
      .where((name) => name.isNotEmpty)
      .map((name) => name.characters.first.toUpperCase())
      .join();

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      padding: const EdgeInsets.all(Space.xs),
      decoration: BoxDecoration(color: colors.primary, shape: BoxShape.circle),
      // The letters follow the circle, not the phone's text size.
      child: FittedBox(
        child: Text(
          _initials,
          textScaler: TextScaler.noScaling,
          style: (size > Sizes.avatar ? AppText.title : AppText.label).copyWith(
            color: colors.onPrimary,
          ),
        ),
      ),
    );
  }
}
