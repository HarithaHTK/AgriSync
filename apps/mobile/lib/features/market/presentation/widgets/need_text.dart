import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/widgets.dart';

/// "Nimal Perera".
String posterName(FeedPost post) =>
    '${post.postedBy.firstName} ${post.postedBy.lastName}';

/// When it's needed: the post's due day, or else its period.
String neededWhen(BuildContext context, FeedPost post) {
  final format = context.format;
  final due = post.dueDate;
  if (due != null) return format.day(parseDay(due));
  final start = format.day(parseDay(post.periodStart));
  if (post.periodStart == post.periodEnd) return start;
  return AppLocalizations.of(context)
      .dateRange(start: start, end: format.day(parseDay(post.periodEnd)));
}

/// Whether a request can still be made for [portion]: something is needed, and
/// none of [pending] is for it.
bool isOpenPortion(FeedPostPortion portion, List<SupplyRequest> pending) =>
    portion.remaining > 0 &&
    !pending.any((request) => request.portionId == portion.id);
