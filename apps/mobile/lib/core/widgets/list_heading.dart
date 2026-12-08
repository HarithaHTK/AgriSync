import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:flutter/widgets.dart';

/// The name of a group of rows that run the full width.
class ListHeading extends StatelessWidget {
  const ListHeading(this.title, {super.key});

  final String title;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(
      Space.screen,
      Space.xl,
      Space.screen,
      Space.sm,
    ),
    child: Semantics(header: true, child: Text(title, style: AppText.heading)),
  );
}
