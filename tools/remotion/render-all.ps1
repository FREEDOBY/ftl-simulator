# 등록된 모든 유스케이스 영상을 out\<CompositionId>.mp4 로 렌더링
$ids = npx remotion compositions --quiet
foreach ($id in $ids) {
    if ($id.Trim()) {
        npx remotion render $id.Trim() "out\$($id.Trim()).mp4"
    }
}
