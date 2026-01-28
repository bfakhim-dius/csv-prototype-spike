permit(principal,action,resource)
when {
    context.http_request.http_method != "INVALID_METHOD"
};