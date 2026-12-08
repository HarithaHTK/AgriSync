import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:flutter/widgets.dart';

/// The top of a detail screen: what it is, the figure that matters in large
/// type, and its status.
class DetailHeader extends StatelessWidget {
  const DetailHeader({
    required this.title,
    required this.figure,
    this.status = const [],
    super.key,
  });

  /// Usually the product.
  final String title;

  /// Usually the quantity.
  final String figure;

  /// Status chips.
  final List<Widget> status;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: Space.xs,
    children: [
      Text(title, style: AppText.heading),
      Text(figure, style: AppText.largeTitle),
      if (status.isNotEmpty)
        Padding(
          padding: const EdgeInsets.only(top: Space.xs),
          child: Wrap(
            spacing: Space.sm,
            runSpacing: Space.xs,
            children: status,
          ),
        ),
    ],
  );
}
