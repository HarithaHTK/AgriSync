import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/fade_in.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/list_heading.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/row_group.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// A list from the API in all its states: loading, rows, empty, and error with
/// a retry. Pull to refresh. Rows stay during a refresh, and after one that
/// failed, with the reason above them.
class AsyncList<T> extends StatelessWidget {
  const AsyncList({
    required this.value,
    required this.onRefresh,
    required this.itemBuilder,
    required this.empty,
    this.header,
    this.where,
    this.noMatch,
    this.footer,
    this.groupBy,
    super.key,
  }) : assert(
         (where == null) == (noMatch == null),
         'A filter needs a message for when nothing matches.',
       );

  final AsyncValue<List<T>> value;

  /// Loads again. Also used by the retry button. Its errors show through
  /// [value].
  final Future<Object?> Function() onRefresh;

  final Widget Function(BuildContext context, T item) itemBuilder;

  /// Shown when there is nothing at all.
  final EmptyState empty;

  /// Above the rows, such as a search field. Hidden when there is nothing.
  final Widget? header;

  /// Which rows to show.
  final bool Function(T item)? where;

  /// Shown when [where] leaves nothing.
  final String? noMatch;

  /// Under the last row, such as a button for more.
  final Widget? footer;

  /// Rows next to each other with the same answer share a panel, under it as a
  /// heading.
  final String Function(T item)? groupBy;

  Future<void> _refresh() => onRefresh().then((_) {}, onError: (_) {});

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final items = value.value;
    final error = value.isLoading ? null : value.error;

    if (items == null) {
      if (error == null) return const LoadingRows();
      return ErrorState(
        message: AppFailure.from(error).messages(l10n).join('\n'),
        onRetry: _refresh,
      );
    }

    final shown = where == null ? items : items.where(where!).toList();
    return FadeIn(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (items.isNotEmpty) ?header,
          if (error != null)
            Padding(
              padding: const EdgeInsets.all(Space.screen),
              child: FormErrors(
                messages: AppFailure.from(error).messages(l10n),
              ),
            ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: _refresh,
              child: shown.isEmpty
                  ? CustomScrollView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      slivers: [
                        SliverFillRemaining(
                          hasScrollBody: false,
                          child: Center(
                            child: items.isEmpty
                                ? empty
                                : EmptyState(message: noMatch!),
                          ),
                        ),
                      ],
                    )
                  : ListView.builder(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.only(
                        top: Space.xs,
                        bottom: Space.lg,
                      ),
                      keyboardDismissBehavior:
                          ScrollViewKeyboardDismissBehavior.onDrag,
                      itemCount: shown.length + (footer == null ? 0 : 1),
                      itemBuilder: (context, index) => index == shown.length
                          ? footer!
                          : _row(context, shown, index),
                    ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _row(BuildContext context, List<T> shown, int index) {
    final group = groupBy?.call(shown[index]);
    final first = index == 0 || group != groupBy?.call(shown[index - 1]);
    final row = GroupedRow(
      first: first,
      last:
          index == shown.length - 1 || group != groupBy?.call(shown[index + 1]),
      child: itemBuilder(context, shown[index]),
    );
    if (!first || group == null) return row;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [ListHeading(group), row],
    );
  }
}
